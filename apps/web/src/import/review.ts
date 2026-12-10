import {type Data,type Transaction,TRANSFER,sameMovement,dedupeHash,normalizeCounterparty} from '../domain';
import {type ParsedStatement,type ImportRow} from './common';
import {classify,EXTERNAL} from './classify';
import {tidyMerchant} from '../merchants';
import {internalSignals,counterpartKey} from '../movementRules';
import {validateBalance} from './statement';
export type Status='new'|'duplicate'|'own'|'maybe'|'paired'|'confirmed'|'review';
export type ReviewRow={row:ImportRow;include:boolean;status:Status;type:Transaction['type'];category:string;other:string;merchant:string};
const prefix=(id?:string)=>id?.split(':')[0]??'';
export const ends=(r:ReviewRow,account:string)=>r.row.amountCents<0?{from:account,to:r.other}:{from:r.other,to:account};
function matchNotification(row:ImportRow,account:string,transactions:Transaction[],used:Set<string>){
 const name=normalizeCounterparty(row.counterpartyName??row.description);
 return transactions.find(t=>t.source==='shortcut'&&!used.has(t.id)&&t.bank.toLowerCase()===account.toLowerCase()&&t.amountCents===Math.abs(row.amountCents)&&t.direction===(row.amountCents<0?'out':'in')&&Math.abs(Date.parse(t.date)-Date.parse(row.date))<=864e5&&normalizeCounterparty(t.merchant)===name);
}
export function missingNotifications(st:ParsedStatement,account:string,data:Data){
 if(!st.opening&&!st.closing)return [];
 const dates=st.rows.map(r=>r.date).sort(),start=st.opening?.date??dates[0],end=st.closing?.date??dates.at(-1),used=new Set<string>();
 if(!start||!end)return [];
 for(const row of st.rows){const match=matchNotification(row,account,data.transactions,used);if(match)used.add(match.id);}
 return data.transactions.filter(t=>t.source==='shortcut'&&t.bank.toLowerCase()===account.toLowerCase()&&t.date>=start&&t.date<=end&&!used.has(t.id)&&t.status!=='confirmed');
}
export function findPair(list:Transaction[],c:{amountCents:number;from:string;to:string;date:string;externalId:string},used:Set<string>){return list.find(t=>t.type==='transfer'&&!used.has(t.id)&&!t.pairedExternalId&&prefix(t.externalId)!==prefix(c.externalId)&&t.amountCents===c.amountCents&&Math.abs(Date.parse(t.date)-Date.parse(c.date))<=3*864e5&&((t.bank===c.from&&(t.toAccount===c.to||t.toAccount===EXTERNAL))||(t.toAccount===c.to&&t.bank===EXTERNAL)));}
export function buildReview(st:ParsedStatement,account:string,data:Data):ReviewRow[]{
 const known=new Set(data.transactions.flatMap(t=>[t.externalId,t.pairedExternalId].filter((v):v is string=>!!v))),used=new Set<string>(),balance=validateBalance(st);
 return st.rows.map(row=>{
  let s=classify(row,{account,owner:data.profile.ownerName,assets:data.assets??[],categories:data.categories.map(c=>c.name)});
  if(row.kind==='transfer'&&data.profile.ownAccounts?.length){const candidate:Transaction={id:row.externalId,type:row.amountCents<0?'expense':'income',amountCents:Math.abs(row.amountCents),merchant:row.counterpartyName??row.description,bank:account,category:'Otros',date:row.date,source:'import',channel:'transfer',direction:row.amountCents<0?'out':'in',rawText:`${row.description} ${row.counterpartyIban??''}`};const signals=internalSignals(candidate,data).count,remembered=data.profile.ownCounterparties?.[counterpartKey(candidate)];if(signals<2&&remembered!==true)s={...s,type:row.amountCents<0?'expense':'income',other:'',own:signals===1&&remembered===undefined?'maybe':'no'};}
  const known_=s.type==='transfer'?null:tidyMerchant(row.description,data.merchantRules),names=data.categories.map(c=>c.name);
  const category=s.type==='expense'&&known_?.category&&names.includes(known_.category)?known_.category:s.category||'Otros';
  const r:ReviewRow={row,include:true,status:'new',type:s.type,category,other:s.other,merchant:(known_?.name??row.description).slice(0,200)||'Movimiento importado'};
  if(known.has(row.externalId))return {...r,include:false,status:'duplicate'};
  const notification=matchNotification(row,account,data.transactions,used);
  if(notification){used.add(notification.id);return {...r,status:balance.ok===false||st.needsReview?'review':'confirmed'};}
  if(s.type==='transfer'){const p=findPair(data.transactions,{...ends(r,account),amountCents:Math.abs(row.amountCents),date:row.date,externalId:row.externalId},used);if(p)used.add(p.id);return {...r,status:p?'paired':'own'};}
  return {...r,status:balance.ok===false||st.needsReview?'review':s.own==='maybe'?'maybe':'new'};
 });
}
export function applyReview(rows:ReviewRow[],data:Data,account:string,statement?:ParsedStatement){
 const used=new Set<string>(),created:Transaction[]=[];let transactions=[...data.transactions],paired=0;
 for(const r of rows){
  if(!r.include||r.status==='duplicate')continue;
  const amountCents=Math.abs(r.row.amountCents),{from,to}=ends(r,account);
  if(r.type==='transfer'){
   if(!r.other||from===to)throw Error(`Elige la otra cuenta de «${r.merchant}».`);
   const p=findPair(data.transactions,{amountCents,from,to,date:r.row.date,externalId:r.row.externalId},used);
   if(p){used.add(p.id);transactions=transactions.map(t=>t.id===p.id?{...t,bank:from,toAccount:to,pairedExternalId:r.row.externalId}:t);paired++;continue;}
  }
  const item:Transaction={id:crypto.randomUUID(),type:r.type,amountCents,merchant:r.merchant,bank:r.type==='transfer'?from:account,...(r.type==='transfer'?{toAccount:to}:{}),category:r.type==='transfer'?TRANSFER:r.category,date:r.row.date,...(r.row.time?{time:r.row.time}:{}),source:'import',externalId:r.row.externalId,direction:r.row.amountCents<0?'out':'in',status:r.status==='review'?'review':'confirmed',rawText:r.row.description.slice(0,4000),parser:statement?.format==='ai'?'ai:local':'rules:statement'};
  const existing=transactions.find(t=>sameMovement(t,item)||t.source==='shortcut'&&t.bank.toLowerCase()===account.toLowerCase()&&t.amountCents===amountCents&&t.direction===item.direction&&Math.abs(Date.parse(t.date)-Date.parse(item.date))<=864e5&&normalizeCounterparty(t.merchant)===normalizeCounterparty(r.row.counterpartyName??r.row.description));if(existing){transactions=transactions.map(t=>t.id===existing.id?{...t,status:item.status,pending:item.status==='review',dedupeHash:dedupeHash(t),...(t.rawText?{}:{rawText:item.rawText}),...(t.parser?{}:{parser:item.parser})}:t);continue;}
  created.push({...item,dedupeHash:dedupeHash(item)});
 }
 // Statements listed oldest first are reversed so, within a day, the later movement is stored (and shown) first.
 if(rows.length>1&&rows[0].row.date<rows[rows.length-1].row.date)created.reverse();
 const names=created.flatMap(t=>[t.bank,t.toAccount??'']).filter(Boolean);
 const remembered=Object.fromEntries(rows.filter(r=>r.include&&r.status==='maybe'&&r.row.kind==='transfer').map(r=>[normalizeCounterparty(r.row.counterpartyName??r.row.description).split(' ').filter(Boolean).sort().join(' '),r.type==='transfer']));
 const missing=statement?new Set(missingNotifications(statement,account,data).map(t=>t.id)):new Set<string>();
 transactions=transactions.map(t=>missing.has(t.id)?{...t,status:'review',pending:true}:t);
 return {data:{...data,transactions:[...created,...transactions],accounts:Array.from(new Set([...data.accounts,...names])),...(Object.keys(remembered).length?{profile:{...data.profile,ownCounterparties:{...data.profile.ownCounterparties,...remembered}}}:{})},created:created.length,paired,missing:missing.size};
}

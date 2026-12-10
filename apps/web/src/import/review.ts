import {type Data,type Transaction,TRANSFER,sameMovement,dedupeHash,normalizeCounterparty} from '../domain';
import {type ParsedStatement,type ImportRow} from './common';
import {classify,EXTERNAL} from './classify';
import {tidyMerchant} from '../merchants';
import {internalSignals,counterpartKey} from '../movementRules';
export type Status='new'|'duplicate'|'own'|'maybe'|'paired';
export type ReviewRow={row:ImportRow;include:boolean;status:Status;type:Transaction['type'];category:string;other:string;merchant:string};
const prefix=(id?:string)=>id?.split(':')[0]??'';
export const ends=(r:ReviewRow,account:string)=>r.row.amountCents<0?{from:account,to:r.other}:{from:r.other,to:account};
export function findPair(list:Transaction[],c:{amountCents:number;from:string;to:string;date:string;externalId:string},used:Set<string>){return list.find(t=>t.type==='transfer'&&!used.has(t.id)&&!t.pairedExternalId&&prefix(t.externalId)!==prefix(c.externalId)&&t.amountCents===c.amountCents&&Math.abs(Date.parse(t.date)-Date.parse(c.date))<=3*864e5&&((t.bank===c.from&&(t.toAccount===c.to||t.toAccount===EXTERNAL))||(t.toAccount===c.to&&t.bank===EXTERNAL)));}
export function buildReview(st:ParsedStatement,account:string,data:Data):ReviewRow[]{
 const known=new Set(data.transactions.flatMap(t=>[t.externalId,t.pairedExternalId].filter((v):v is string=>!!v))),used=new Set<string>();
 return st.rows.map(row=>{
  let s=classify(row,{account,owner:data.profile.ownerName,assets:data.assets??[],categories:data.categories.map(c=>c.name)});
  if(row.kind==='transfer'&&data.profile.ownAccounts?.length){const candidate:Transaction={id:row.externalId,type:row.amountCents<0?'expense':'income',amountCents:Math.abs(row.amountCents),merchant:row.counterpartyName??row.description,bank:account,category:'Otros',date:row.date,source:'import',channel:'transfer',direction:row.amountCents<0?'out':'in',rawText:`${row.description} ${row.counterpartyIban??''}`};const signals=internalSignals(candidate,data).count,remembered=data.profile.ownCounterparties?.[counterpartKey(candidate)];if(signals<2&&remembered!==true)s={...s,type:row.amountCents<0?'expense':'income',other:'',own:signals===1&&remembered===undefined?'maybe':'no'};}
  const known_=s.type==='transfer'?null:tidyMerchant(row.description,data.merchantRules),names=data.categories.map(c=>c.name);
  const category=s.type==='expense'&&known_?.category&&names.includes(known_.category)?known_.category:s.category||'Otros';
  const r:ReviewRow={row,include:true,status:'new',type:s.type,category,other:s.other,merchant:(known_?.name??row.description).slice(0,200)||'Movimiento importado'};
  if(known.has(row.externalId))return {...r,include:false,status:'duplicate'};
  if(s.type==='transfer'){const p=findPair(data.transactions,{...ends(r,account),amountCents:Math.abs(row.amountCents),date:row.date,externalId:row.externalId},used);if(p)used.add(p.id);return {...r,status:p?'paired':'own'};}
  return {...r,status:s.own==='maybe'?'maybe':'new'};
 });
}
export function applyReview(rows:ReviewRow[],data:Data,account:string){
 const used=new Set<string>(),created:Transaction[]=[];let transactions=[...data.transactions],paired=0;
 for(const r of rows){
  if(!r.include||r.status==='duplicate')continue;
  const amountCents=Math.abs(r.row.amountCents),{from,to}=ends(r,account);
  if(r.type==='transfer'){
   if(!r.other||from===to)throw Error(`Elige la otra cuenta de «${r.merchant}».`);
   const p=findPair(data.transactions,{amountCents,from,to,date:r.row.date,externalId:r.row.externalId},used);
   if(p){used.add(p.id);transactions=transactions.map(t=>t.id===p.id?{...t,bank:from,toAccount:to,pairedExternalId:r.row.externalId}:t);paired++;continue;}
  }
  const item:Transaction={id:crypto.randomUUID(),type:r.type,amountCents,merchant:r.merchant,bank:r.type==='transfer'?from:account,...(r.type==='transfer'?{toAccount:to}:{}),category:r.type==='transfer'?TRANSFER:r.category,date:r.row.date,...(r.row.time?{time:r.row.time}:{}),source:'import',externalId:r.row.externalId,direction:r.row.amountCents<0?'out':'in',status:'confirmed',rawText:r.row.description.slice(0,4000),parser:'rules:statement'};
  const existing=transactions.find(t=>sameMovement(t,item));if(existing){transactions=transactions.map(t=>t.id===existing.id?{...t,status:'confirmed',pending:false,dedupeHash:dedupeHash(t),...(t.rawText?{}:{rawText:item.rawText}),...(t.parser?{}:{parser:item.parser})}:t);continue;}
  created.push({...item,dedupeHash:dedupeHash(item)});
 }
 // Statements listed oldest first are reversed so, within a day, the later movement is stored (and shown) first.
 if(rows.length>1&&rows[0].row.date<rows[rows.length-1].row.date)created.reverse();
 const names=created.flatMap(t=>[t.bank,t.toAccount??'']).filter(Boolean);
 const remembered=Object.fromEntries(rows.filter(r=>r.include&&r.status==='maybe'&&r.row.kind==='transfer').map(r=>[normalizeCounterparty(r.row.counterpartyName??r.row.description).split(' ').filter(Boolean).sort().join(' '),r.type==='transfer']));
 return {data:{...data,transactions:[...created,...transactions],accounts:Array.from(new Set([...data.accounts,...names])),...(Object.keys(remembered).length?{profile:{...data.profile,ownCounterparties:{...data.profile.ownCounterparties,...remembered}}}:{})},created:created.length,paired};
}

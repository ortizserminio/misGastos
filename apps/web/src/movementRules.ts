import {type Data,type Transaction,normalizeCounterparty} from './domain';

const words=(s:string)=>normalizeCounterparty(s).split(' ').filter(Boolean).sort().join(' ');
const own=(data:Data)=>data.profile.ownAccounts??[];
const account=(data:Data,name:string)=>own(data).find(a=>a.alias.toLowerCase()===name.toLowerCase());
const counterpart=(t:Transaction)=>t.merchant.replace(/^(?:Bizum\s+(?:a|de)|Transferencia\s+(?:a|de))\s+/i,'').trim();
export function internalSignals(t:Transaction,data:Data){
 if(t.channel!=='transfer')return {count:0,other:undefined as string|undefined,pair:undefined as Transaction|undefined};
 const name=words(counterpart(t)),variants=[data.profile.ownerName,...(data.profile.ownerVariants??[])].filter(Boolean),names=variants.map(words);
 const abbreviated=variants.some(v=>{const parts=normalizeCounterparty(v).split(' ').filter(Boolean),candidate=normalizeCounterparty(counterpart(t)).split(' ').filter(Boolean);return parts.length>=3&&candidate.length===parts.length&&candidate[0]===parts[0]&&candidate.slice(1).every((p,i)=>p===parts[i+1][0]);});
 const byName=!!name&&(names.includes(name)||abbreviated);
 const iban=(t.rawText??'').replace(/\s/g,'').toUpperCase(),last4=iban.match(/(?:[A-Z]{2}\d{2}[A-Z0-9]{10,30}|\b\d{4}\b)/)?.[0].slice(-4);
 const byIban=!!last4&&own(data).some(a=>a.ibanLast4.toUpperCase()===last4&&a.alias!==t.bank);
 const other=own(data).find(a=>a.ibanLast4&&a.ibanLast4.toUpperCase()===last4&&a.alias!==t.bank)?.alias;
 const pair=data.transactions.find(x=>x.id!==t.id&&x.channel==='transfer'&&x.bank!==t.bank&&x.amountCents===t.amountCents&&x.direction!==t.direction&&Math.abs(Date.parse(x.date)-Date.parse(t.date))<=2*864e5&&account(data,x.bank)&&account(data,t.bank));
 return {count:Number(byName)+Number(byIban)+Number(!!pair),other:other??pair?.bank,pair};
}
export function refundSuggestion(t:Transaction,items:Transaction[]){
 if(t.channel!=='bizum'||t.direction!=='in')return undefined;
 return items.filter(x=>x.type==='expense'&&x.amountCents>t.amountCents&&Date.parse(t.date)-Date.parse(x.date)>=0&&Date.parse(t.date)-Date.parse(x.date)<=7*864e5).sort((a,b)=>b.date.localeCompare(a.date))[0];
}
export function classifyIncoming(t:Transaction,data:Data):Transaction{
 if(t.channel==='transfer'){
  const key=words(counterpart(t)),remembered=data.profile.ownCounterparties?.[key],s=internalSignals(t,data);
  if(remembered===true||s.count>=2){const target=s.other??'Cuenta externa mía';return {...t,type:'transfer',bank:t.direction==='in'?target:t.bank,toAccount:t.direction==='in'?t.bank:target,category:'Transferencia',linkedTo:s.pair?.id,pending:!s.pair,status:s.pair?'confirmed':'review',...(s.pair?{skipBalance:true}:{})};}
  if(s.count===1&&remembered===undefined)return {...t,pending:true,status:'review'};
 }
 return t;
}
export const counterpartKey=(t:Transaction)=>words(counterpart(t));

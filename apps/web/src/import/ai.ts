import {parseAmount,parseDate,withIds,type ParsedStatement} from './common';

type Options={url?:string;model?:string;fetcher?:typeof fetch};
type Line={fecha:string;concepto:string;importe:string;contraparte:string|null;saldo:string|null};
export async function interpretar(texto:string,options:Options={}):Promise<Line[]>{
 const url=options.url??import.meta.env.VITE_STATEMENT_AI_URL;
 if(!url)return [];
 const endpoint=new URL('/api/chat',url);
 const response=await (options.fetcher??fetch)(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:options.model??import.meta.env.VITE_STATEMENT_AI_MODEL??'qwen3.5:4b',stream:false,options:{temperature:0},messages:[{role:'system',content:'Extrae movimientos bancarios. Devuelve únicamente JSON: {"movimientos":[{"fecha":"AAAA-MM-DD","concepto":"texto","importe":"importe literal con signo","contraparte":"texto o null","saldo":"importe literal o null"}]}. No inventes importes ni fechas.'},{role:'user',content:texto}]})});
 if(!response.ok)throw Error('La IA local no está disponible. Comprueba su configuración.');
 const payload=await response.json();let parsed:unknown;
 try{parsed=JSON.parse(payload.message?.content??'');}catch{return [];}
 if(!parsed||typeof parsed!=='object'||!Array.isArray((parsed as {movimientos?:unknown}).movimientos))return [];
 return (parsed as {movimientos:unknown[]}).movimientos.filter((value):value is Line=>{
  if(!value||typeof value!=='object')return false;
  const v=value as Record<string,unknown>;
  if(typeof v.fecha!=='string'||typeof v.concepto!=='string'||!v.concepto.trim()||typeof v.importe!=='string'||!(typeof v.contraparte==='string'||v.contraparte===null)||!(typeof v.saldo==='string'||v.saldo===null))return false;
  if(!texto.includes(v.importe))return false;
  try{return !!parseDate(v.fecha)&&parseAmount(v.importe)!==0;}catch{return false;}
 });
}
export async function interpretStatement(pages:string[],bankName:string,options:Options={}):Promise<ParsedStatement>{
 if(!(options.url??import.meta.env.VITE_STATEMENT_AI_URL))throw Error('No hay reglas para este banco. Configura VITE_STATEMENT_AI_URL para usar la IA local o importa un CSV.');
 const lines=(await Promise.all(pages.map(page=>interpretar(page,options)))).flat();
 if(!lines.length)throw Error('La IA no ha encontrado movimientos verificables en el PDF.');
 const rows=withIds('ai',lines.map(line=>({date:parseDate(line.fecha),amountCents:parseAmount(line.importe),description:line.concepto.slice(0,200),kind:'other' as const,...(line.contraparte?{counterpartyName:line.contraparte}:{})})));
 const first=lines.find(line=>line.saldo!==null),last=[...lines].reverse().find(line=>line.saldo!==null);
 const opening=first?{date:parseDate(first.fecha),valueCents:parseAmount(first.saldo!)-parseAmount(first.importe)}:undefined;
 const closing=last?{date:parseDate(last.fecha),valueCents:parseAmount(last.saldo!)}:undefined;
 return {format:'ai',bankName,rows,needsReview:true,...(opening?{opening}:{}),...(closing?{closing}:{})};
}

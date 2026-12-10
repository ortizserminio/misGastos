import {type ParsedStatement,type RowKind,type ImportRow,parseAmount,withIds} from './common';
import {type PdfItem,type PdfPage,pdfText} from './pdfText';
import {validDate} from '../domain';
// Trade Republic "Extracto de cuenta" PDF: columns FECHA · TIPO · DESCRIPCIÓN · ENTRADA DE DINERO · SALIDA DE DINERO · BALANCE.
// Each row starts with "01 dic" in the date column and the year on the line below.
const MONTHS=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'],DAY=/^(\d{1,2})\s+([a-zé]{3,4})\.?$/i,MONEY=/^-?[\d.]+,\d{2}\s*€$/;
function trDate(day:string,year:string){const m=day.trim().match(DAY),mon=m?MONTHS.indexOf(m[2].toLowerCase().slice(0,3))+1:0,d=`${year}-${String(mon).padStart(2,'0')}-${m?.[1].padStart(2,'0')}`;if(!mon||!validDate(d))throw Error(`Fecha no válida: ${day} ${year}`);return d;}
export const isTradeRepublicPdf=(pages:PdfPage[])=>/TRBK[A-Z0-9]{4,7}|Trade Republic Bank/i.test(pdfText(pages))&&pages.some(p=>p.some(i=>i.str==='TRANSACCIONES DE CUENTA'||i.str==='TIPO'));
function kindOf(type:string):RowKind{const t=type.toLowerCase();if(t.includes('tarjeta'))return 'card';if(t.startsWith('transferencia'))return 'transfer';if(t.startsWith('inter'))return 'interest';if(t.startsWith('operar'))return 'trade';return 'other';}
type Cols={fecha:number;tipo:number;desc:number;entrada:number;salida:number;balance:number};
function columns(page:PdfPage):Cols|undefined{
 const tipo=page.find(i=>i.str==='TIPO');if(!tipo)return;
 const near=(f:(s:string)=>boolean)=>page.find(i=>f(i.str)&&Math.abs(i.y-tipo.y)<=6),fecha=near(s=>s==='FECHA'),desc=near(s=>/^DESCRIPCI/.test(s)),entrada=near(s=>/^ENTRADA/.test(s)),salida=near(s=>/^SALIDA/.test(s)),balance=near(s=>s==='BALANCE');
 if(!fecha||!desc||!entrada||!salida||!balance)return;
 return {fecha:fecha.x,tipo:tipo.x,desc:desc.x,entrada:entrada.x,salida:salida.x,balance:balance.x};
}
const text=(items:PdfItem[])=>[...items].sort((a,b)=>b.y-a.y||a.x-b.x).map(i=>i.str).join(' ').replace(/\s+/g,' ').trim();
export function parseTradeRepublicPdf(pages:PdfPage[]):ParsedStatement{
 const all=pdfText(pages),ownIban=pages[0]?.find(i=>/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(i.str))?.str;
 const raw:Omit<ImportRow,'externalId'>[]=[];let cols:Cols|undefined,closing:ParsedStatement['closing'];
 for(const page of pages){
  cols=columns(page)??cols;if(!cols)continue;const c=cols,top=page.find(i=>i.str==='TIPO')?.y??Infinity;
  const end=page.find(i=>/^RESUMEN DEL BALANCE/.test(i.str))?.y??90;
  const starts=page.filter(i=>DAY.test(i.str)&&Math.abs(i.x-c.fecha)<6&&i.y<top-4&&i.y>end).sort((a,b)=>b.y-a.y);
  starts.forEach((start,k)=>{
   const bottom=Math.max(starts[k+1]?starts[k+1].y+4:-Infinity,start.y-30,end),own=page.filter(i=>i.y<=start.y+4&&i.y>bottom);
   const year=own.find(i=>/^\d{4}$/.test(i.str)&&Math.abs(i.x-c.fecha)<6)?.str;if(!year)return;
   const inn=own.find(i=>MONEY.test(i.str)&&i.x>=c.entrada-8&&i.x<c.salida-4),out=own.find(i=>MONEY.test(i.str)&&i.x>=c.salida-4&&i.x<c.balance-4);
   const amountCents=inn?Math.abs(parseAmount(inn.str)):out?-Math.abs(parseAmount(out.str)):0;if(!amountCents)return;
   const balance=own.find(i=>MONEY.test(i.str)&&i.x>=c.balance-20);if(balance)closing={date:trDate(start.str,year),valueCents:parseAmount(balance.str)};
   const type=text(own.filter(i=>i.x>=c.tipo-4&&i.x<c.desc-4)),description=text(own.filter(i=>i.x>=c.desc-4&&i.x<c.entrada-8)),kind=kindOf(type);
   const m=description.match(/^(?:Incoming transfer from|Outgoing transfer for)\s+(.+?)\s*(?:\(([A-Z]{2}\d{2}[A-Z0-9]{10,30})\))?\s*$/);
   const instrument=kind==='trade'?description.match(/(?:execution|Buy trade|Sell trade|Compra|Venta)\s+[A-Z]{2}[A-Z0-9]{9}\d\s+(.+?)(?:,\s*quantity:.*)?$/i)?.[1]:undefined;
   const label=kind==='interest'?'Intereses Trade Republic':kind==='transfer'?m?.[1]:kind==='trade'?instrument:description;
   raw.push({date:trDate(start.str,year),amountCents,kind,description:(label||description||type||'Movimiento Trade Republic').slice(0,200),...(kind==='transfer'&&m?.[1]?{counterpartyName:m[1]}:{}),...(m?.[2]?{counterpartyIban:m[2]}:{}),...(instrument?{instrument}:{})});
  });
 }
 if(!raw.length)throw Error('No he encontrado movimientos en este PDF de Trade Republic.');
 const period=all.match(/(\d{1,2}\s+[a-zé]{3,4})\.?\s+(\d{4})\s*-\s*\d{1,2}\s+[a-zé]{3,4}\.?\s+\d{4}/i),summary=pages[0]?.find(i=>i.str==='Cuenta corriente');
 const initial=summary&&pages[0].filter(i=>MONEY.test(i.str)&&Math.abs(i.y-summary.y)<=4).sort((a,b)=>a.x-b.x)[0];
 const opening=period&&initial?{date:trDate(period[1],period[2]),valueCents:parseAmount(initial.str)}:undefined;
 return {format:'traderepublic',bankName:'Trade Republic',...(ownIban?{ownIban}:{}),...(opening?{opening}:{}),...(closing?{closing}:{}),rows:withIds(`trpdf${ownIban?'-'+ownIban.slice(-4):''}`,raw)};
}

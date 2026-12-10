import {type ParsedStatement} from './common';
import {parseCsv} from './csv';
import {isTradeRepublic,parseTradeRepublic} from './traderepublic';
import {readPdf,type PdfPage,pdfText} from './pdfText';
import {assertReadablePdf} from './statement';
import {interpretStatement} from './ai';
import {bankFromIban} from './classify';
import {isN26,parseN26} from './n26';
import {isBbva,parseBbva} from './bbva';
import {isTradeRepublicPdf,parseTradeRepublicPdf} from './trPdf';
export type Detected={kind:'statement';statement:ParsedStatement}|{kind:'csv';rows:string[][]};
export async function readStatement(file:File):Promise<Detected>{
 if(file.size>10*1024*1024)throw Error('El archivo supera 10 MB.');
 const buffer=await file.arrayBuffer();
 if(/\.pdf$/i.test(file.name)||file.type==='application/pdf'){
  let pages:PdfPage[];try{pages=await readPdf(buffer);}catch{throw Error('No he podido abrir el PDF. Comprueba que no tenga contraseña.');}
  assertReadablePdf(pages);
  if(isN26(pages))return {kind:'statement',statement:parseN26(pages)};
  if(isBbva(pages))return {kind:'statement',statement:parseBbva(pages)};
  if(isTradeRepublicPdf(pages))return {kind:'statement',statement:parseTradeRepublicPdf(pages)};
  const all=pdfText(pages),iban=all.replace(/\s/g,'').match(/ES\d{22}/)?.[0];
  const bank=bankFromIban(iban)??(['Santander','CaixaBank','ING','Sabadell','Bankinter','Ibercaja','Openbank'].find(name=>all.toLowerCase().includes(name.toLowerCase()))??'Banco desconocido');
  return {kind:'statement',statement:await interpretStatement(pages.map(page=>pdfText([page])),bank)};
 }
 if(/\.xlsx$/i.test(file.name)){
  const {readSheet}=await import('read-excel-file/browser');
  const rows=(await readSheet(new Blob([buffer]))).map(row=>row.map(cell=>cell instanceof Date?`${String(cell.getDate()).padStart(2,'0')}/${String(cell.getMonth()+1).padStart(2,'0')}/${cell.getFullYear()}`:String(cell??'')));
  if(rows.length<2)throw Error('El Excel está vacío.');
  return {kind:'csv',rows};
 }
 if(/\.xls$/i.test(file.name))throw Error('El formato .xls antiguo no se puede leer. Exporta .xlsx o CSV.');
 let text=new TextDecoder('utf-8').decode(buffer);if(text.includes('�'))text=new TextDecoder('windows-1252').decode(buffer);
 const rows=parseCsv(text);if(rows.length<2)throw Error('El CSV está vacío.');
 return isTradeRepublic(rows[0])?{kind:'statement',statement:parseTradeRepublic(rows)}:{kind:'csv',rows};
}

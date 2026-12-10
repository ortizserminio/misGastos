import type {ParsedStatement} from './common';
import type {PdfPage} from './pdfText';

export function assertReadablePdf(pages:PdfPage[]){if(!pages.some(page=>page.some(item=>item.str.trim())))throw Error('Este PDF no contiene texto legible. Puede estar escaneado; exporta un PDF con texto o un CSV/Excel desde tu banco.');}
export function validateBalance(statement:ParsedStatement){
 const {opening,closing}=statement;
 if(!opening||!closing)return {ok:null as boolean|null,differenceCents:null as number|null};
 const calculated=opening.valueCents+statement.rows.reduce((sum,row)=>sum+row.amountCents,0);
 return {ok:calculated===closing.valueCents,differenceCents:closing.valueCents-calculated,calculatedCents:calculated};
}

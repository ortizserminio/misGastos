import {it,expect,vi} from 'vitest';
import {readStatement} from './detect';

vi.mock('read-excel-file/browser',()=>({readSheet:vi.fn(async()=>[['Fecha','Concepto','Importe'],['10/09/2026','Café','-2,50']])}));
it('envía Excel al mismo mapeo de columnas que CSV',async()=>{
 const file=new File(['xlsx'],'extracto.xlsx');
 const result=await readStatement(file);
 expect(result).toEqual({kind:'csv',rows:[['Fecha','Concepto','Importe'],['10/09/2026','Café','-2,50']]});
});

import {it,expect,vi} from 'vitest';
import {interpretar} from './ai';
it('descarta un importe inventado por la IA',async()=>{
 const fetcher=vi.fn().mockResolvedValue({ok:true,json:async()=>({message:{content:JSON.stringify({movimientos:[{fecha:'2026-01-01',concepto:'Compra',importe:'999,99',contraparte:'Tienda',saldo:null}]})}})});
 expect(await interpretar('01/01/2026 Compra -12,50 €',{url:'http://localhost:11434',fetcher})).toEqual([]);
});

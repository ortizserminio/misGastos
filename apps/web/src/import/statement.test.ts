import {describe,it,expect} from 'vitest';
import {validateBalance,assertReadablePdf} from './statement';
import type {ParsedStatement} from './common';

const base:ParsedStatement={format:'csv',bankName:'Banco',opening:{date:'2026-01-01',valueCents:10000},closing:{date:'2026-01-31',valueCents:8500},rows:[{externalId:'a',date:'2026-01-03',amountCents:-1500,description:'Compra',kind:'card'}]};
describe('extracto',()=>{
 it('valida un saldo que cuadra',()=>expect(validateBalance(base).ok).toBe(true));
 it('muestra la diferencia cuando no cuadra',()=>expect(validateBalance({...base,closing:{date:'2026-01-31',valueCents:9000}}).differenceCents).toBe(500));
 it('avisa cuando el PDF no contiene texto',()=>expect(()=>assertReadablePdf([[]])).toThrow(/escaneado/));
});

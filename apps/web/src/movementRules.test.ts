import {describe,it,expect} from 'vitest';
import {emptyData,summary,type Transaction} from './domain';
import {internalSignals,refundSuggestion,classifyIncoming} from './movementRules';
import {accountDelta} from './assets';
const tx=(extra:Partial<Transaction>={}):Transaction=>({id:'out',type:'expense',amountCents:6000,merchant:'Transferencia a Ortiz Ester',bank:'BBVA',category:'Otros',date:'2026-12-10',source:'shortcut',direction:'out',channel:'transfer',...extra});
const data=()=>({...emptyData(),profile:{...emptyData().profile,ownerName:'Ester Ortiz',ownAccounts:[{alias:'BBVA',bank:'BBVA',ibanLast4:'1234'},{alias:'N26',bank:'N26',ibanLast4:'5678'}]}});
describe('own transfers and refunds',()=>{
 it('matches reordered unaccented names without treating one signal as sufficient',()=>{const d=data(),t=tx();expect(internalSignals(t,d).count).toBe(1);expect(classifyIncoming(t,d).type).toBe('expense');});
 it('requires two signals and excludes a transfer from spending',()=>{const d=data(),t=tx({rawText:'IBAN ES1234567890123456785678'});expect(internalSignals(t,d).count).toBe(2);const transfer=classifyIncoming(t,d);expect(transfer.type).toBe('transfer');expect(summary([transfer],'2026-12').expense).toBe(0);});
 it('finds an opposite movement within two days on another own account',()=>{const d=data(),t=tx();d.transactions=[tx({id:'in',bank:'N26',direction:'in',date:'2026-12-09'})];expect(internalSignals(t,d).count).toBe(2);});
 it('suggests a smaller received Bizum without linking it automatically',()=>{const spent=tx({id:'dinner',type:'expense',channel:'card',merchant:'Cena',date:'2026-12-08'}),received=tx({id:'bizum',type:'income',amountCents:1500,channel:'bizum',direction:'in',merchant:'Bizum de Ana'});expect(refundSuggestion(received,[spent])?.id).toBe('dinner');expect(received.linkedTo).toBeUndefined();const refund={...received,type:'refund' as const,linkedTo:'dinner'};expect(summary([spent,refund],'2026-12').expense).toBe(4500);});
 it('does not propose older or larger Bizum receipts',()=>{const spent=tx({id:'dinner',type:'expense',channel:'card',date:'2026-12-01'}),received=tx({id:'bizum',type:'income',amountCents:7000,channel:'bizum',direction:'in'});expect(refundSuggestion(received,[spent])).toBeUndefined();});
 it('counts three confirmed dinner refunds against the same expense',()=>{const spent=tx({id:'dinner',type:'expense',channel:'card',merchant:'Cena'}),refunds=[1,2,3].map(n=>tx({id:`refund-${n}`,type:'refund',amountCents:1500,channel:'bizum',direction:'in',linkedTo:'dinner'}));expect(summary([spent,...refunds],'2026-12').expense).toBe(1500);});
 it('adds a confirmed refund to the account balance',()=>{expect(accountDelta('BBVA',tx({type:'refund',amountCents:1500,channel:'bizum',direction:'in'}))).toBe(1500);});
});

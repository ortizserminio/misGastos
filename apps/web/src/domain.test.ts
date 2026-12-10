import {describe,it,expect} from 'vitest';
import {parseMoney, summary, validateBackup, mergeTransactions, emptyData, byRecent, timeInSpain, dayAmount} from './domain';
const tx={id:'one',type:'expense' as const,amountCents:1050,merchant:'Tienda demo',bank:'Efectivo',category:'Otros',date:'2026-09-22',source:'manual' as const};
describe('money and data integrity',()=>{
 it('formats compact daily amounts',()=>{expect([1240,28556,99999,125000,1200000].map(dayAmount)).toEqual(['12€','286€','1k','1,3k','12k']);});
 it('groups imported category names without prototype collisions',()=>{const result=summary([{...tx,category:'constructor'}], '2026-09');expect(result.grouped).toEqual([['constructor',1050]]);});
 it('parses exact cents and rejects ambiguous amounts',()=>{expect(parseMoney('10,50')).toBe(1050); for(const bad of ['1.234,50','0','-1','1.001','abc']) expect(()=>parseMoney(bad)).toThrow();});
 it('keeps income separate and handles zero comparison base',()=>{const result=summary([tx,{...tx,id:'two',type:'income',amountCents:5000}], '2026-09');expect(result.expense).toBe(1050);expect(result.income).toBe(5000);expect(result.change).toBe(null);});
 it('restores valid backup and rejects impossible dates and fractional cents',()=>{const data={...emptyData(),transactions:[tx]};expect(validateBackup(JSON.stringify(data))).toEqual(data);expect(()=>validateBackup(JSON.stringify({...data,transactions:[{...tx,date:'2026-02-30'}]}))).toThrow();expect(()=>validateBackup(JSON.stringify({...data,transactions:[{...tx,amountCents:1.5}]}))).toThrow();});
 it('merges shortcuts idempotently without duplicating manual expenses',()=>{const remote={...tx,id:'remote',source:'shortcut' as const,externalId:'event-123'};expect(mergeTransactions([tx,remote],[{...remote,id:'another'}])).toHaveLength(2);expect(mergeTransactions([tx],[remote,remote])).toHaveLength(1);});
});
describe('data v3 migration',()=>{
 it('migrates v1 backups adding default categories and empty profile',()=>{const v1={version:1,transactions:[tx],accounts:['Efectivo'],budgets:{}};const d=validateBackup(JSON.stringify(v1));expect(d.version).toBe(3);expect(d.categories.map(c=>c.name)).toContain('Alimentación');expect(d.profile).toEqual({displayName:'',ownerName:''});});
 it('keeps shortcut review flags while migrating an old budget',()=>{const pending={...tx,id:'pending',source:'shortcut' as const,pending:true,skipBalance:true};const v2={version:2,transactions:[pending],accounts:['Efectivo'],budgets:{'2026-10':70000}};const migrated=validateBackup(JSON.stringify(v2));expect(migrated.version).toBe(3);expect(migrated.transactions[0]).toMatchObject({pending:true,skipBalance:true});expect(migrated.planning.months['2026-10'].plannedSpendCents).toBe(70000);expect(validateBackup(JSON.stringify(migrated)).transactions[0]).toMatchObject({pending:true,skipBalance:true});});
 it('accepts transfers between different accounts and excludes them from totals',()=>{const t={...tx,id:'tr',type:'transfer' as const,bank:'TR',toAccount:'N26',category:'Transferencia',source:'import' as const,externalId:'tr:1'};const d={...emptyData(),transactions:[tx,t]};expect(validateBackup(JSON.stringify(d)).transactions).toHaveLength(2);expect(()=>validateBackup(JSON.stringify({...d,transactions:[{...t,toAccount:'TR'}]}))).toThrow();const s=summary([tx,t],'2026-09');expect(s.expense).toBe(1050);expect(s.income).toBe(0);});
 it('rejects duplicated category names',()=>{expect(()=>validateBackup(JSON.stringify({...emptyData(),categories:[{name:'Ocio',color:'#7c3aed'},{name:'ocio',color:'#7c3aed'}]}))).toThrow();});
});
describe('shortcut expenses deleted by the user',()=>{
 it('are not brought back by a later sync and survive a backup round trip',()=>{const remote={...tx,id:'r1',source:'shortcut' as const,externalId:'ev-1'};expect(mergeTransactions([tx],[remote],['ev-1'])).toHaveLength(1);const d={...emptyData(),dismissed:['ev-1']};expect(validateBackup(JSON.stringify(d)).dismissed).toEqual(['ev-1']);expect(validateBackup(JSON.stringify(emptyData())).dismissed).toBeUndefined();});
});
describe('ordering',()=>{
 it('shows the most recent first using the time when known and list order otherwise',()=>{const a={...tx,id:'a',date:'2026-09-23',time:'09:00'},b={...tx,id:'b',date:'2026-09-23',time:'17:21'},c={...tx,id:'c',date:'2026-09-24'},d={...tx,id:'d',date:'2026-09-22'},e={...tx,id:'e',date:'2026-09-23'};expect(byRecent([a,d,b,e,c]).map(t=>t.id)).toEqual(['c','b','a','e','d']);});
 it('accepts only valid times and converts UTC timestamps to Spanish time',()=>{const d={...emptyData(),transactions:[{...tx,time:'17:21'}]};expect(validateBackup(JSON.stringify(d)).transactions[0].time).toBe('17:21');expect(()=>validateBackup(JSON.stringify({...d,transactions:[{...tx,time:'25:00'}]}))).toThrow();expect(timeInSpain('2026-09-23T15:21:27Z')).toBe('17:21');});
});
describe('shortcut sync robustness',()=>{
 it('skips an invalid remote expense instead of blocking the others',()=>{const good={...tx,id:'g',source:'shortcut' as const,externalId:'g'},bad={...good,id:'b',externalId:'b',time:'24:15'};expect(mergeTransactions([],[bad,good]).map(t=>t.id)).toEqual(['g']);});
 it('never formats a Spanish time as 24:xx',()=>{expect(timeInSpain('2026-09-24T22:15:00Z')).toBe('00:15');});
});

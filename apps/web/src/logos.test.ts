// @ts-ignore Node types are excluded from the app tsconfig.
import {readdirSync} from 'node:fs';
import {expect,it} from 'vitest';
import {logoFor,logoRules} from './logos';

it.each([
 ['WWW.AMAZON','amazon'],['AMZN','amazon'],['Amazon Prime','amazon'],['Amazon Prime Video','primevideo'],
 ['MGP*Wallapop SLU','wallapop'],['GOOGLE *YouTube Music','youtube'],['Ad free for PrimeVideo','primevideo'],
 ['PRIMARK MURCIA','primark'],['PULL AND BEAR','pullandbear'],['Pull&Bear','pullandbear'],
 ['Universidad Miguel Hernández','umh'],['UNIVERSIDAD MIGUEL HER','umh'],['UMH','umh'],
 ['Chat gpt','chatgpt'],['Open IA','chatgpt'],['OpenAI','chatgpt'],['Anthropic','claude'],['Claude','claude'],
 ['H&M','hm'],["McDonald's",'mcdonalds'],["Domino's",'dominos'],['El Corte Inglés','corteingles'],['Hipercor','corteingles'],
 ['Cepsa','cepsa'],['Moeve','cepsa'],['Waylet','repsol'],['The North Face','northface'],['Disney+','disney'],
 ['HBO Max','hbomax'],['CONSUM ELX A MORA','consum'],['apple.com/bill','apple'],['itunes','apple'],
 ['Uber Eats','ubereats'],['Uber','uber'],['Bizum a Zara','bizum'],['DIA 1706','dia'],['MP**DIA 1706','dia'],
 ['Supermercado Dia','dia'],['ZARA_S','zara'],['Uber Eats_S','ubereats'],['Compra Supermercados DIA','dia'],
])('%s', (merchant,key)=>expect(logoFor({type:'expense',merchant})).toBe('/logos/'+key+'.webp'));

it.each(['Comida del dia','Parking centro','Orangerie','Tienda de barrio','BPM','Bolton','Mangostán','Pineapple','Steamboat','Ahmed','Carlos H M','Día de playa','Dia del padre'])('ignores %s',merchant=>{
 expect(logoFor({type:'expense',merchant})).toBeUndefined();
});
it.each([['N26','n26'],['Trade Republic','traderepublic'],['BBVA','bbva'],['Otra cuenta','ing']])('transfer to %s',(toAccount,key)=>{
 expect(logoFor({type:'transfer',toAccount,merchant:'ING'})).toBe('/logos/'+key+'.webp');
});
it('matches the local logo inventory',()=>{
 const files:string[]=readdirSync(new URL('../public/logos/',import.meta.url));
 expect(logoRules.map(([,key])=>key+'.webp').sort()).toEqual(files.filter(f=>f.endsWith('.webp')).sort());
});

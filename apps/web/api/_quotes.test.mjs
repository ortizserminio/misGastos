import test from 'node:test';
import assert from 'node:assert/strict';
import handler from './quotes.mjs';

process.env.SUPABASE_URL = 'https://demo.supabase.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key-demo';
const request = (url, auth = true) => ({method:'GET', url, headers:{authorization:auth?'Bearer valid-access-token-for-tests':''}});
async function call(req) { let status=0, body; const res={status(n){status=n;return this;},setHeader(){return this;},json(x){body=x;return this;}}; await handler(req,res); return {status,body}; }
function mock() {
  const calls=[];
  globalThis.fetch=async (url, options) => {
    calls.push({url,options});
    if (url.includes('auth/v1/user')) return new Response(JSON.stringify({id:'u1'}));
    if (url.includes('/search?')) return new Response(JSON.stringify({quotes:[{symbol:'SXR8.DE',longname:'iShares Core',exchDisp:'XETRA',quoteType:'ETF'},{symbol:'NEWS',shortname:'News',quoteType:'NEWS'},{symbol:'bad symbol',quoteType:'EQUITY'}]}));
    if (url.includes('/chart/')) {
      const symbol=decodeURIComponent(url.split('/chart/')[1].split('?')[0]);
      if (symbol==='MISSING') throw Error('Unavailable');
      const meta={USD:{regularMarketPrice:100,chartPreviousClose:98,currency:'USD'},GBX:{regularMarketPrice:10000,previousClose:9900,currency:'GBp'},'SXR8.DE':{regularMarketPrice:200,previousClose:195,currency:'EUR'},AAPL:{regularMarketPrice:100,previousClose:98,currency:'USD'}}[symbol];
      return new Response(JSON.stringify({chart:{result:meta?[{meta:{...meta,regularMarketTime:1700000000}}]:[]}}));
    }
    if (url.includes('frankfurter')) return new Response(JSON.stringify({rates:{USD:2,GBP:.8}}));
    throw Error(`Unexpected URL ${url}`);
  };
  return calls;
}
test('requires a session',async()=>{mock();assert.equal((await call(request('/api/quotes?symbols=AAPL',false))).status,401);});
test('search filters types and maps exchange',async()=>{mock();assert.deepEqual((await call(request('/api/quotes?search=ishares'))).body.results,[{symbol:'SXR8.DE',name:'iShares Core',exchange:'XETRA',type:'ETF'}]);});
test('converts USD, pence and EUR; isolates failures and caches quotes',async()=>{
  const calls=mock(); const first=await call(request('/api/quotes?symbols=USD,GBX,SXR8.DE,MISSING'));
  assert.equal(first.status,200); assert.equal(first.body.quotes.USD.priceEur,50); assert.equal(first.body.quotes.GBX.priceEur,125); assert.equal(first.body.quotes['SXR8.DE'].priceEur,200);
  assert.deepEqual(first.body.missing,['MISSING']); assert.equal(first.body.quotes.USD.changePct,2/98*100);
  await call(request('/api/quotes?symbols=USD')); assert.equal(calls.filter(x=>x.url.includes('/chart/USD?')).length,1);
  assert.ok(calls.filter(x=>x.url.includes('yahoo.com')).every(x=>x.options.headers['User-Agent'] && x.options.signal));
});
test('rejects invalid symbols',async()=>{mock();assert.equal((await call(request('/api/quotes?symbols=bad%20symbol'))).status,422);});
test('history uses Friday for Saturday and converts with that day’s rate',async()=>{
  mock();
  globalThis.fetch=async url=>{
    if(url.includes('auth/v1/user'))return new Response(JSON.stringify({id:'u1'}));
    if(url.includes('/chart/'))return new Response(JSON.stringify({chart:{result:[{meta:{currency:'USD'},timestamp:[Date.parse('2026-12-04')/1000],indicators:{quote:[{close:[100]}]}}]}}));
    if(url.includes('2026-12-04?from=EUR'))return new Response(JSON.stringify({rates:{USD:2}}));
    throw Error(url);
  };
  const result=await call(request('/api/quotes?history=FRIDAY&date=2026-12-05'));
  assert.equal(result.status,200);assert.equal(result.body.date,'2026-12-04');assert.equal(result.body.closeEur,50);
});
test('history rejects future and invalid dates, and reports missing prices',async()=>{
  mock();assert.equal((await call(request('/api/quotes?history=AAPL&date=2099-01-01'))).status,422);
  assert.equal((await call(request('/api/quotes?history=AAPL&date=2026-02-30'))).status,422);
  globalThis.fetch=async url=>url.includes('auth/v1/user')?new Response(JSON.stringify({id:'u1'})):new Response(JSON.stringify({chart:{result:[{meta:{currency:'EUR'},timestamp:[],indicators:{quote:[{close:[]}]}}]}}));
  const result=await call(request('/api/quotes?history=EMPTY&date=2026-12-05'));
  assert.equal(result.status,404);assert.equal(result.body.error,'price_not_found');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import handler from './quotes.mjs';

process.env.SUPABASE_URL='https://demo.supabase.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY='service-key-demo';
const request=(url,auth=true)=>({method:'GET',url,headers:{authorization:auth?'Bearer valid-access-token-for-tests':''}});
async function call(req){let status=0,body;const res={status(n){status=n;return this;},setHeader(){return this;},json(x){body=x;return this;}};await handler(req,res);return {status,body};}
function mock(){const calls=[];globalThis.fetch=async url=>{calls.push(url);if(url.includes('auth/v1/user'))return new Response(JSON.stringify({id:'u1'}));if(url.includes('/quote?'))return new Response(JSON.stringify(url.includes('MISSING')?{c:0}:{c:100,d:2,dp:2,pc:98,t:1700000000}));if(url.includes('/search?'))return new Response(JSON.stringify({result:[{symbol:'AAPL',description:'Apple Inc.'},{symbol:'bad symbol',description:'Bad'}]}));if(url.includes('frankfurter'))return new Response(JSON.stringify({rates:{EUR:.9}}));throw Error('unexpected URL');};return calls;}
test('requires a session and configuration',async()=>{mock();delete process.env.FINNHUB_API_KEY;assert.equal((await call(request('/api/quotes?symbols=AAPL'))).status,503);process.env.FINNHUB_API_KEY='test-key';assert.equal((await call(request('/api/quotes?symbols=AAPL',false))).status,401);});
test('returns quotes, missing symbols and cached prices',async()=>{const calls=mock();process.env.FINNHUB_API_KEY='test-key';const first=await call(request('/api/quotes?symbols=AAPL,MISSING'));assert.equal(first.status,200);assert.equal(first.body.quotes.AAPL.price,100);assert.equal(first.body.eurRate,.9);assert.deepEqual(first.body.missing,['MISSING']);await call(request('/api/quotes?symbols=AAPL'));assert.equal(calls.filter(x=>x.includes('/quote?symbol=AAPL')).length,1);});
test('filters search results',async()=>{mock();process.env.FINNHUB_API_KEY='test-key';assert.deepEqual((await call(request('/api/quotes?search=apple'))).body.results,[{symbol:'AAPL',name:'Apple Inc.'}]);});

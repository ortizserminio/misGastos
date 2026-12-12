import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import shortcut,{hashToken} from './shortcut.mjs';
import account from './account.mjs';
import statementAi,{config} from './statement-ai.mjs';
process.env.SUPABASE_URL='https://demo.supabase.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY='service-key-demo';
const token='long-personal-token-123456789012345';
const result=()=>({status(c){this.code=c;return this;},setHeader(){return this;},json(b){this.body=b;return this;}});
const reply=(body,status=200)=>new Response(body===null?null:JSON.stringify(body),{status});
function install({usage=1,banks=['N26'],tokenFound=true}={}){const calls=[];globalThis.fetch=async(url,options={})=>{const path=String(url).replace(process.env.SUPABASE_URL+'/','');calls.push({path,method:options.method??'GET',body:options.body});if(path.startsWith('rest/v1/shortcut_tokens?'))return reply(path.includes('select=device_name')?[{device_name:'iPhone',created_at:'2026-12-11',last_used_at:null}]:(tokenFound?[{user_id:'u1',token_hash:hashToken(token)}]:[]));if(path==='rest/v1/rpc/bump_shortcut_usage')return reply(usage);if(path==='rest/v1/rpc/cleanup_shortcut_text')return reply(null,204);if(path.startsWith('rest/v1/user_data?'))return reply([{data:{profile:{shortcutBanks:banks}}}]);if(path==='auth/v1/user')return reply({id:'u1'});if(path.startsWith('rest/v1/shortcut_events?'))return reply([]);if(path==='rest/v1/shortcut_events'&&options.method==='POST')return reply([JSON.parse(options.body)],201);if(path.startsWith('auth/v1/admin/users/'))return reply(null,204);if(path.startsWith('rest/v1/'))return reply([]);throw Error(path);};return calls;}
const request=(body,headers={})=>({method:'POST',url:'/api/shortcut',headers:{authorization:`Bearer ${token}`,...headers},body});
test('revoking one device leaves the other device usable',async()=>{
 const first=token,second='second-device-token-123456789012345';
 const active=new Set([hashToken(first),hashToken(second)]);
 const calls=install();
 const baseFetch=globalThis.fetch;
 globalThis.fetch=async(url,options={})=>{
  const path=String(url);
  if(path.includes('shortcut_tokens?token_hash=')){
   const hash=path.match(/token_hash=eq\.([a-f0-9]+)/)?.[1];
   return reply(hash&&active.has(hash)?[{user_id:'u1',token_hash:hash}]:[]);
  }
  if(path.includes('shortcut_tokens?token_hash=eq.')&&options.method==='DELETE')return reply(null,204);
  return baseFetch(url,options);
 };
 active.delete(hashToken(first));
 let res=result();await shortcut(request({importe:'1,00'}),res);assert.equal(res.code,401);
 res=result();await shortcut(request({importe:'2,00'},{authorization:`Bearer ${second}`}),res);assert.equal(res.code,201);
 assert.ok(calls.some(c=>c.path==='rest/v1/rpc/bump_shortcut_usage'));
});
test('returns 429 at per-token hourly limit',async()=>{install({usage:-1});const res=result();await shortcut(request({importe:'1,00'}),res);assert.equal(res.code,429);});
test('returns 413 before authenticating an oversized body',async()=>{const calls=install();const res=result();await shortcut(request('x'.repeat(16385)),res);assert.equal(res.code,413);assert.equal(calls.length,0);});
test('ignores a bank that user did not select',async()=>{const calls=install({banks:['BBVA']});const res=result();await shortcut(request({app:'N26',titulo:'Pago',texto:'Has pagado 2,00 € en TIENDA'}),res);assert.equal(res.body.ignored,true);assert.ok(!calls.some(c=>c.path==='rest/v1/shortcut_events'));});
test('accepts any known bank when user has not chosen banks',async()=>{for(const banks of [null,[]]){const calls=install({banks});const res=result();await shortcut(request({app:'N26',titulo:'Pago',texto:'Has pagado 2,00 € en TIENDA'}),res);assert.notEqual(res.body.ignored,true);assert.ok(calls.some(c=>c.path==='rest/v1/shortcut_events'&&c.method==='POST'));}});
test('still ignores unknown apps when user has not chosen banks',async()=>{const calls=install({banks:null});const res=result();await shortcut(request({app:'Instagram',titulo:'Pago',texto:'Has pagado 2,00 € en TIENDA'}),res);assert.equal(res.body.ignored,true);assert.ok(!calls.some(c=>c.path==='rest/v1/shortcut_events'));});
test('opportunistic cleanup runs on authenticated request',async()=>{const calls=install();await shortcut(request({importe:'1,00'}),result());assert.ok(calls.some(c=>c.path==='rest/v1/rpc/cleanup_shortcut_text'));});
test('export omits token hash and deletion removes auth user',async()=>{const calls=install();let res=result();await account({method:'GET',headers:{authorization:`Bearer ${token}`}},res);assert.equal(res.code,200);assert.ok(res.body.shortcut_tokens.every(row=>!('token_hash' in row))); assert.ok(calls.some(c=>c.path.includes('shortcut_tokens?')&&c.path.includes('select=device_name')));res=result();await account({method:'DELETE',headers:{authorization:`Bearer ${token}`},body:{confirmacion:'BORRAR'}},res);assert.equal(res.code,200);assert.ok(calls.some(c=>c.path==='auth/v1/admin/users/u1'&&c.method==='DELETE'));});
test('statement provider stays disabled without a key',async()=>{delete process.env.STATEMENT_AI_KEY;process.env.STATEMENT_AI_PROVIDER='gemini';process.env.STATEMENT_AI_MODEL='demo';assert.throws(config,/activada/);install();const res=result();await statementAi({method:'POST',headers:{authorization:`Bearer ${token}`},body:{texto:'Pago 2,00 €'}},res);assert.equal(res.code,503);});

test('SQL cleanup removes raw text after 30 days and auth deletion cascades user tables',()=>{
 const sql=readFileSync(new URL('../../../supabase/migrations/20261211120000_shortcut_devices.sql',import.meta.url),'utf8');
 const schema=readFileSync(new URL('../../../supabase/schema.sql',import.meta.url),'utf8');
 assert.match(sql,/set raw_text=null where raw_text is not null and created_at < now\(\)-interval '30 days'/);
 for(const table of ['user_data','shortcut_tokens','push_subscriptions','chat_usage','statement_ai_usage'])assert.match(schema,new RegExp(`create table if not exists public\\.${table}[\\s\\S]*?references auth\\.users on delete cascade`));
 assert.match(schema,/shortcut_events add column if not exists user_id uuid references auth.users on delete cascade/);
});

test('rejects credentials in URL even with a valid header',async()=>{const calls=install();const req=request({importe:'1,00'});req.url='/api/shortcut?token='+token;const res=result();await shortcut(req,res);assert.equal(res.code,400);assert.equal(calls.length,0);});

test('production shortcut rejects HTTP',async()=>{const before=process.env.VERCEL_ENV;process.env.VERCEL_ENV='production';try{const calls=install();const res=result();await shortcut(request({importe:'1,00'},{'x-forwarded-proto':'http'}),res);assert.equal(res.code,403);assert.equal(calls.length,0);}finally{if(before===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=before;}});

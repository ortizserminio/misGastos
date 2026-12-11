import {createClient,type SupabaseClient} from '@supabase/supabase-js';
import {type Data,type Transaction,timeInSpain} from '../domain';
import type {Remote} from './sync';
const url=import.meta.env.VITE_SUPABASE_URL as string|undefined,anon=import.meta.env.VITE_SUPABASE_ANON_KEY as string|undefined;
export const client:SupabaseClient|null=url&&anon?createClient(url,anon,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null;
const check=<T,>(r:{data:T;error:unknown}):NonNullable<T>=>{if(r.error)throw r.error;return r.data as NonNullable<T>;};
export function remoteFor(db:SupabaseClient,uid:string):Remote{return {
 load:async()=>{const r=await db.from("user_data").select("data,version").eq("user_id",uid).maybeSingle();if(r.error)throw r.error;return r.data;},
 create:async(data:Data)=>check(await db.from('user_data').insert({user_id:uid,data,version:1}).select('version').single()).version,
 update:async(data:Data,version:number)=>{const rows=check(await db.from('user_data').update({data,version:version+1,updated_at:new Date().toISOString()}).eq('user_id',uid).eq('version',version).select('version'));return rows.length?rows[0].version:null;},
};}
const hex=(buf:ArrayBuffer)=>[...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');
// Cada dispositivo conserva su propio token; solo el SHA-256 llega a la base de datos.
export async function createShortcutToken(db:SupabaseClient,uid:string,deviceName='Nuevo dispositivo'){
 const bytes=crypto.getRandomValues(new Uint8Array(32)),token=btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 const token_hash=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)));
 check(await db.from('shortcut_tokens').insert({token_hash,user_id:uid,device_name:deviceName.trim().slice(0,80)||'Nuevo dispositivo'}));return token;
}
export async function hasShortcutToken(db:SupabaseClient){return check(await db.from('shortcut_tokens').select('created_at').limit(1)).length>0;}
export async function listShortcutTokens(db:SupabaseClient){return check(await db.from('shortcut_tokens').select('token_hash,device_name,created_at,last_used_at').order('created_at',{ascending:false}));}
export async function revokeShortcutToken(db:SupabaseClient,hash:string){check(await db.from('shortcut_tokens').delete().eq('token_hash',hash));}
export async function savePushSubscription(db:SupabaseClient,uid:string,subscription:PushSubscription){
 const json=subscription.toJSON(),endpoint=subscription.endpoint;
 if(!json.keys?.p256dh||!json.keys.auth)throw Error('Suscripción incompleta.');
 check(await db.from('push_subscriptions').delete().eq('endpoint',endpoint));
 check(await db.from('push_subscriptions').insert({user_id:uid,endpoint,p256dh:json.keys.p256dh,auth:json.keys.auth,user_agent:navigator.userAgent}));
}
export async function deletePushSubscription(db:SupabaseClient,endpoint:string){check(await db.from('push_subscriptions').delete().eq('endpoint',endpoint));}
export async function fetchShortcutEvents(db:SupabaseClient):Promise<Transaction[]>{
 const rows=check(await db.from('shortcut_events').select('event_id,amount_cents,merchant,bank,kind,direction,channel,parser,occurred_at,created_at').order('occurred_at',{ascending:false}));
 return rows.map(r=>({id:String(r.event_id).slice(0,200),type:r.kind==='income'?'income' as const:'expense' as const,amountCents:r.amount_cents,merchant:String(r.merchant??'').trim().slice(0,200)||'Apple Pay',bank:String(r.bank??'').trim().slice(0,100)||'Efectivo',category:'Otros',date:String(r.occurred_at).slice(0,10),...(r.created_at&&timeInSpain(r.created_at)?{time:timeInSpain(r.created_at)}:{}),source:'shortcut',externalId:String(r.event_id).slice(0,200),direction:r.direction==='in'?'in' as const:'out' as const,channel:r.channel??'other',status:'provisional' as const,...(r.parser?{parser:String(r.parser).slice(0,200)}:{})}));
}

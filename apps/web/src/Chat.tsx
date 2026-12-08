import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ArrowDownLeft,ArrowLeftRight,ArrowUp,ArrowUpRight,Check,MessageCircle,SquarePen,X} from 'lucide-react';
import {money,TRANSFER,validTransaction,type Transaction} from './domain';
import './chat.css';

// A movement the AI prepared from what the user wrote. Nothing is saved until the user taps a button on its card.
export type ChatDraft={type:Transaction['type'];amountCents:number;merchant:string;bank:string;toAccount?:string;category:string;date:string};
export type ChatMessage={role:'user'|'assistant';content:string;drafts?:ChatDraft[]};
const suggestions=['¿Cómo voy este mes?','¿En qué gasto más este mes?','Apunta 12 € de comida en N26','Compara este mes con el anterior'];
// The model may answer with light Markdown; show it as plain text.
export const plain=(text:string)=>text.replace(/\*\*(.+?)\*\*/g,'$1').replace(/^\s*[*-]\s+/gm,'• ').replace(/^#+\s*/gm,'').trim();

const validDraft=(d:any):d is ChatDraft=>validTransaction({...d,id:'draft',source:'manual',category:d?.type==='transfer'?TRANSFER:d?.category});

export async function askChat(token:string,messages:ChatMessage[],fetcher:typeof fetch=fetch):Promise<{reply:string;remaining?:number;drafts:ChatDraft[]}>{
 const response=await fetcher('/api/chat',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({messages:messages.map(({role,content})=>({role,content}))})});
 const body=await response.json().catch(()=>null) as {reply?:string;remaining?:number;drafts?:unknown;error?:string;message?:string}|null;
 if(!response.ok||!body?.reply){const error=new Error(body?.message||'No se ha podido obtener respuesta.') as Error&{code?:string};error.code=body?.error;throw error;}
 return {reply:body.reply,remaining:body.remaining,drafts:Array.isArray(body.drafts)?body.drafts.filter(validDraft).slice(0,10):[]};
}

// Turns the drafts into real movements. "review" ones arrive pending, like the shortcut's, and wait in Revisar.
export function draftsToTransactions(drafts:ChatDraft[],review:boolean):Transaction[]{
 return drafts.map(d=>({id:crypto.randomUUID(),type:d.type,amountCents:d.amountCents,merchant:d.merchant,bank:d.bank,...(d.type==='transfer'&&d.toAccount?{toAccount:d.toAccount}:{}),category:d.type==='transfer'?TRANSFER:d.category,date:d.date,source:'manual' as const,...(review?{pending:true}:{})}));
}

const day=(date:string)=>{const t=new Date(),y=new Date();y.setDate(t.getDate()-1);const iso=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;return date===iso(t)?'hoy':date===iso(y)?'ayer':new Date(date+'T12:00:00').toLocaleDateString('es-ES',{day:'numeric',month:'short'});};

function DraftCard({drafts,onRecord}:{drafts:ChatDraft[];onRecord?:(items:Transaction[],review:boolean)=>void}){
 const [items,setItems]=useState(drafts),[done,setDone]=useState<''|'recorded'|'review'>(''),[saveError,setSaveError]=useState('');
 const heading=useRef<HTMLElement>(null);
 if(!items.length&&!done)return <p className="chat-drafts-gone">Has quitado todos los movimientos.</p>;
 const count=items.length===1?'1 movimiento':`${items.length} movimientos`;
 const act=(review:boolean)=>{try{onRecord?.(draftsToTransactions(items,review),review);setSaveError('');setDone(review?'review':'recorded');requestAnimationFrame(()=>heading.current?.focus());}catch(e){setSaveError((e as Error).message);}};
 return <section className={`chat-drafts${done?' is-done':''}`} aria-label="Movimientos preparados">
  <header ref={heading} tabIndex={-1} aria-live="polite">{done==='recorded'?<><Check size={16}/> {items.length===1?'Apuntado':'Apuntados'}</>:done==='review'?<><Check size={16}/> {items.length===1?'Enviado':'Enviados'} a Revisar</>:<>{count} {items.length===1?'listo':'listos'} para apuntar</>}</header>
  <ul>{items.map((d,i)=>{const Icon=d.type==='income'?ArrowDownLeft:d.type==='transfer'?ArrowLeftRight:ArrowUpRight;return <li key={i}>
   <span className={`chat-draft-icon ${d.type}`}><Icon size={17}/></span>
   <span className="chat-draft-text"><strong>{d.merchant}</strong><small>{d.type==='transfer'?`${d.bank} → ${d.toAccount}`:`${d.bank} · ${d.category}`} · {day(d.date)}</small></span>
   <b className={d.type==='income'?'positive':''}>{d.type==='income'?'+':d.type==='transfer'?'':'−'}{money(d.amountCents)}</b>
   {!done&&<button type="button" className="chat-draft-remove" aria-label={`Quitar ${d.merchant}`} onClick={()=>setItems(items.filter((_,j)=>j!==i))}><X size={16}/></button>}
  </li>;})}</ul>
  {!done&&onRecord&&<div className="chat-draft-actions"><button type="button" className="chat-draft-primary" onClick={()=>act(false)}>Apuntar</button><button type="button" onClick={()=>act(true)}>Mandar a revisar</button></div>}
  {saveError&&<p role="alert">{saveError}</p>}
 </section>;
}

// AI chat. Without a cloud session, or while the server has no AI key, the local rule-based assistant (fallback) is shown instead.
export default function Chat({getToken,fallback,fetcher,onRecord}:{getToken?:()=>Promise<string|null>;fallback:ReactNode;fetcher?:typeof fetch;onRecord?:(items:Transaction[],review:boolean)=>void}){
 const [messages,setMessages]=useState<ChatMessage[]>([]),[draft,setDraft]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[remaining,setRemaining]=useState<number|null>(null),[unavailable,setUnavailable]=useState(false),[open,setOpen]=useState(false);
 const log=useRef<HTMLDivElement>(null),input=useRef<HTMLTextAreaElement>(null);
 useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight;},[messages,busy]);
 // The box grows with the text, up to its max height.
 useEffect(()=>{const t=input.current;if(!t)return;t.style.height='auto';t.style.height=`${Math.min(t.scrollHeight,140)}px`;},[draft,open]);
 // While typing on a phone, the chat fits the space above the keyboard: the page height follows the visual
 // viewport and iOS is not allowed to scroll the whole page up under the status bar.
 useEffect(()=>{
  const vv=window.visualViewport,root=document.documentElement;
  if(!open||!vv){root.style.removeProperty('--chat-vh');return;}
  const fit=()=>{root.style.setProperty('--chat-vh',`${vv.height}px`);if(window.scrollY)window.scrollTo(0,0);if(log.current)log.current.scrollTop=log.current.scrollHeight;};
  fit();vv.addEventListener('resize',fit);vv.addEventListener('scroll',fit);
  return()=>{vv.removeEventListener('resize',fit);vv.removeEventListener('scroll',fit);root.style.removeProperty('--chat-vh');};
 },[open]);
 if(!getToken||unavailable)return <>{unavailable&&<p className="notice chat-unavailable" role="status">El chat con IA aún no está activado. Mientras tanto, aquí tienes el asistente básico.</p>}{fallback}</>;
 async function send(text:string){
  const question=text.trim();if(!question||busy)return;
  const next=[...messages,{role:'user' as const,content:question}].slice(-20);
  setMessages(next);setDraft('');setError('');setBusy(true);
  try{
   const token=await getToken!();if(!token)throw new Error('Inicia sesión para usar el chat.');
   const {reply,remaining,drafts}=await askChat(token,next,fetcher);
   setMessages(current=>[...current,{role:'assistant',content:plain(reply),...(drafts.length?{drafts}:{})}]);if(typeof remaining==='number')setRemaining(remaining);
  }catch(e){const err=e as Error&{code?:string};if(err.code==='ai_not_configured')setUnavailable(true);else setError(err.message);}
  finally{setBusy(false);}
 }
 const meta=remaining!==null?(remaining===1?'Te queda 1 pregunta hoy.':`Te quedan ${remaining} preguntas hoy.`):'Responde la IA gratuita de Google, que puede usar lo que le envías para mejorar sus productos.';
 return <div className={open?'chat-page typing':'chat-page'}>
  <div className="chat-top"><small className="chat-meta">{meta}</small>{messages.length>0&&<button type="button" className="chat-new" aria-label="Nueva conversación" onClick={()=>{setMessages([]);setError('');}} disabled={busy}><SquarePen size={20}/></button>}</div>
  <div ref={log} className="chat-content" aria-label="Conversación">
   {!messages.length&&<div className="chat-empty"><span className="chat-mark"><MessageCircle size={28}/></span><h2>¿Qué quieres saber o apuntar?</h2><div className="chat-suggestions">{suggestions.map(s=><button key={s} type="button" onClick={()=>send(s)} disabled={busy}>{s}</button>)}</div></div>}
   {messages.length>0&&<div className="chat-log" aria-live="polite">{messages.map((m,i)=><div key={i} className={`chat-turn ${m.role==='user'?'chat-turn-mine':'chat-turn-reply'}`}><p className={`chat-bubble ${m.role==="user"?"chat-mine":"chat-reply"}`}><span className="sr-only">{m.role==='user'?'Tú: ':'misGastos: '}</span>{m.content}</p>{m.drafts&&<DraftCard drafts={m.drafts} onRecord={onRecord}/>}</div>)}{busy&&<p className="chat-bubble chat-reply chat-thinking" role="status"><span className="chat-dots" aria-hidden="true"><i/><i/><i/></span><span className="sr-only">Pensando…</span></p>}</div>}
   {error&&<p className="error" role="alert">{error}</p>}
  </div>
  {/* Collapsed pill; while focused or with text it opens into a taller box, like the iOS Claude app. */}
  <form className={open||draft?'chat-form open':'chat-form'} onFocus={()=>setOpen(true)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setOpen(false);}} onSubmit={e=>{e.preventDefault();send(draft);}}>
   <label className="sr-only" htmlFor="chat-input">Tu pregunta</label>
   <textarea ref={input} id="chat-input" rows={1} maxLength={2000} value={draft} placeholder="Pregunta o pide que apunte algo" enterKeyHint="send" onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send(draft);}}}/>
   <button type="submit" className="chat-send" aria-label="Enviar pregunta" disabled={busy||!draft.trim()}><ArrowUp size={20}/></button>
  </form>
 </div>;
}

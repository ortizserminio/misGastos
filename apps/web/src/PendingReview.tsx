import {useState} from 'react';
import {ArrowLeft,Check,ChevronDown,ChevronRight,Trash2} from './icons';
import {money,type Transaction,type Data} from './domain';
import {internalSignals,refundSuggestion,counterpartKey} from './movementRules';
import {Toggle} from 'konsta/react';
import './review.css';
type Props={items:Transaction[];accounts:string[];categories:string[];data?:Data;onConfirm:(t:Transaction,ownDecision?:boolean)=>void;onDelete:(id:string)=>void;onBack:()=>void};
const when=(t:Transaction)=>`${new Date(t.date+'T12:00:00').toLocaleDateString('es-ES',{weekday:'short',day:'numeric',month:'short'})}${t.time?` · ${t.time}`:''}`;
// Shortcut expenses arrive "pending": the shortcut cannot know which card paid, so the user picks the account here.
function Editor({t,accounts,categories,data,onConfirm,onDelete}:{t:Transaction}&Omit<Props,'items'|'onBack'>){
 const [merchant,setMerchant]=useState(t.merchant),[category,setCategory]=useState(t.category),[bank,setBank]=useState(accounts.includes(t.bank)?t.bank:accounts[0]??t.bank),[deduct,setDeduct]=useState(true),[kind,setKind]=useState<Transaction['type']>(t.type);
 const [ownDecision,setOwnDecision]=useState<boolean|undefined>(),[refundId,setRefundId]=useState(''),[otherAccount,setOtherAccount]=useState('');
 const signals=data?internalSignals(t,data):{count:0},suggestion=data?refundSuggestion(t,data.transactions):undefined,askOwn=t.channel==='transfer'&&signals.count===1&&data?.profile.ownCounterparties?.[counterpartKey(t)]===undefined;
 function confirm(){const {pending:_p,skipBalance:_s,...rest}=t;const refund=data?.transactions.find(x=>x.id===refundId),transfer=(kind==='transfer'||ownDecision===true)&&otherAccount?{type:'transfer' as const,bank:t.direction==='in'?otherAccount:bank,toAccount:t.direction==='in'?bank:otherAccount,category:'Transferencia'}:{};onConfirm({...rest,type:kind,direction:kind==='income'||kind==='refund'?'in':t.direction??'out',...transfer,...(refund?{type:'refund' as const,linkedTo:refund.id,category:refund.category}:{}),merchant:merchant.trim()||t.merchant,...(refund||Object.keys(transfer).length?{}:{category}),bank:transfer.bank??bank,status:'confirmed',...(deduct?{}:{skipBalance:true})},ownDecision);}
 return <div className="review-editor">
  <label>Tipo de movimiento<select aria-label={`Tipo de ${t.merchant}`} value={kind} onChange={e=>setKind(e.target.value as Transaction['type'])}><option value="expense">Gasto</option><option value="income">Entrada</option><option value="transfer">Transferencia entre mis cuentas</option><option value="refund">Devolución</option></select></label>
  <label>Comercio<input aria-label={`Comercio de ${t.merchant}`} value={merchant} maxLength={200} onChange={e=>setMerchant(e.target.value)}/></label>
  <div className="review-fields"><label>Cuenta<select aria-label={`Cuenta de ${t.merchant}`} value={bank} onChange={e=>setBank(e.target.value)}>{Array.from(new Set([...accounts,bank])).map(a=><option key={a}>{a}</option>)}</select></label>
   <label>Categoría<select aria-label={`Categoría de ${t.merchant}`} value={category} onChange={e=>setCategory(e.target.value)}>{Array.from(new Set([...(t.type==='income'?['Nómina','Venta','Otros']:categories),category])).map(c=><option key={c}>{c}</option>)}</select></label></div>
  {askOwn&&<fieldset><legend>¿Es una transferencia entre tus cuentas?</legend><label><input type="radio" name={`own-${t.id}`} checked={ownDecision===true} onChange={()=>setOwnDecision(true)}/> Sí</label><label><input type="radio" name={`own-${t.id}`} checked={ownDecision===false} onChange={()=>setOwnDecision(false)}/> No</label></fieldset>}
  {(ownDecision===true||kind==='transfer')&&<label>La otra cuenta<select aria-label="La otra cuenta" value={otherAccount} onChange={e=>setOtherAccount(e.target.value)}><option value="">Elige una cuenta</option>{Array.from(new Set([...accounts,...(data?.profile.ownAccounts?.map(a=>a.alias)??[])])).filter(a=>a!==bank).map(a=><option key={a} value={a}>{a}</option>)}</select></label>}
  {suggestion&&<label>¿Es un reembolso de un gasto?<select aria-label="Vincular reembolso" value={refundId} onChange={e=>setRefundId(e.target.value)}><option value="">No vincular</option><option value={suggestion.id}>{suggestion.merchant} · {money(suggestion.amountCents)}</option></select></label>}
  <label className="review-check"><Toggle checked={deduct} onChange={e=>setDeduct(e.target.checked)}/> {kind==='income'||kind==='refund'?'Sumar al saldo':'Descontar del saldo'} de {bank}</label>
  <div className="review-actions"><button className="icon-button compact danger" aria-label={`Borrar ${t.merchant}`} onClick={()=>onDelete(t.id)}><Trash2 size={18}/></button><button className="primary" disabled={kind==='transfer'&&!otherAccount||askOwn&&ownDecision===undefined&&kind!=='transfer'||ownDecision===true&&!otherAccount} onClick={confirm}><Check size={18}/> Confirmar</button></div>
 </div>;
}
// Compact list: one line per payment; tapping a line opens its editor.
export default function PendingReview({items,onBack,...rest}:Props){
 const [open,setOpen]=useState<string|null>(items.length===1?items[0].id:null);
 return <div className="review-page" aria-label="Por revisar"><header className="set-page-head"><button className="icon-button" aria-label="Volver" onClick={onBack}><ArrowLeft/></button><h1>Por revisar</h1></header>
  {items.length?<><p className="hint">Llegaron del atajo. Toca un movimiento, elige la cuenta y confírmalo.</p>
   <ul className="review-list card">{items.map(t=>{const isOpen=open===t.id;return <li key={t.id} className={`review-item${isOpen?' open':''}`}>
    <button className="review-row" aria-expanded={isOpen} onClick={()=>setOpen(isOpen?null:t.id)}><span className="review-row-main"><strong>{t.type==='income'?'Entrada':t.type==='transfer'?'Transferencia entre tus cuentas':t.type==='refund'?'Devolución':'Gasto'} · {t.merchant}</strong><small>{when(t)}</small></span><strong className={`review-amount${t.type==='income'||t.type==='refund'?' income':''}`}>{t.type==='income'||t.type==='refund'?'+':'−'}{money(t.amountCents)}</strong>{isOpen?<ChevronDown size={20}/>:<ChevronRight size={20}/>}</button>
    {isOpen&&<Editor t={t} {...rest}/>}
   </li>;})}</ul></>
  :<section className="card review-empty"><Check size={28}/><h2>Todo revisado</h2><p>No hay movimientos pendientes.</p><button className="primary" onClick={onBack}>Volver a Gastos</button></section>}
 </div>;
}

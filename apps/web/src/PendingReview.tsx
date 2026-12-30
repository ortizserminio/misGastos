import {MerchantBadge} from './MerchantBadge';
import {useState} from 'react';
import {ArrowDownLeft,ArrowLeft,ArrowUpRight,Check,ChevronRight,Trash2,X} from './icons';
import {money,type Transaction,type Data} from './domain';
import {internalSignals,refundSuggestion,counterpartKey} from './movementRules';
import {Sheet,Toggle} from 'konsta/react';
import DayStrip from './DayStrip';
import './review.css';
type Props={items:Transaction[];accounts:string[];categories:string[];data?:Data;onConfirm:(t:Transaction,ownDecision?:boolean)=>void;onDelete:(id:string)=>void;onBack:()=>void};
const uncertain=(t:Transaction,data?:Data)=>t.channel==='transfer'&&!!data&&internalSignals(t,data).count===1&&data.profile.ownCounterparties?.[counterpartKey(t)]===undefined;
const label=(t:Transaction,doubt:boolean)=>doubt?'¿Entre tus cuentas?':`${t.type==='income'||t.type==='refund'?'Entrada':'Gasto'} · ${t.channel==='bizum'?'Bizum':t.channel==='card'?'Tarjeta':t.channel==='apple_pay'?'Wallet':t.channel==='transfer'?'Transferencia':t.channel==='direct_debit'?'Domiciliación':t.channel==='cash'?'Efectivo':'Aviso'}`;
function Editor({t,accounts,categories,data,onConfirm,onDelete,onClose}:{t:Transaction;accounts:string[];categories:string[];data?:Data;onConfirm:Props['onConfirm'];onDelete:Props['onDelete'];onClose:()=>void}){
 const [merchant,setMerchant]=useState(t.merchant),[category,setCategory]=useState(t.category),[bank,setBank]=useState(accounts.includes(t.bank)?t.bank:accounts[0]??t.bank),[deduct,setDeduct]=useState(!t.skipBalance),[kind,setKind]=useState<Transaction['type']>(t.type);
 const [amount,setAmount]=useState((t.amountCents/100).toFixed(2).replace('.',',')),[date,setDate]=useState(t.date),[time,setTime]=useState(t.time??'');
 const [ownDecision,setOwnDecision]=useState<boolean|undefined>(),[refundId,setRefundId]=useState(''),[otherAccount,setOtherAccount]=useState('');
 const suggestion=data?refundSuggestion(t,data.transactions):undefined,askOwn=uncertain(t,data);
 const cents=Math.round(Number(amount.replace(',','.'))*100),validAmount=Number.isFinite(cents)&&cents>0;
 function confirm(){if(!validAmount)return;const {pending:_p,skipBalance:_s,...rest}=t;const refund=data?.transactions.find(x=>x.id===refundId),transfer=(kind==='transfer'||ownDecision===true)&&otherAccount?{type:'transfer' as const,bank:t.direction==='in'?otherAccount:bank,toAccount:t.direction==='in'?bank:otherAccount,category:'Transferencia'}:{};onConfirm({...rest,type:kind,amountCents:cents,date,...(time?{time}:{}),direction:kind==='income'||kind==='refund'?'in':kind==='transfer'?t.direction??'out':'out',...transfer,...(refund?{type:'refund' as const,linkedTo:refund.id,category:refund.category}:{}),merchant:merchant.trim()||t.merchant,...(refund||Object.keys(transfer).length?{}:{category}),bank:transfer.bank??bank,status:'confirmed',...(deduct?{}:{skipBalance:true})},ownDecision);onClose();}
 return <div className="review-editor">
  <div className="review-sheet-top"><div><span className="review-kind">{label(t,askOwn)}</span><strong className={t.direction==='in'||t.type==='income'?'income':'expense'}>{t.direction==='in'||t.type==='income'?'+':'−'}{money(t.amountCents)}</strong></div><button className="icon-button" aria-label="Cerrar" onClick={onClose}><X size={20}/></button></div>
  <div className="review-segment" role="group" aria-label="Tipo de movimiento">{([['expense','Gasto'],['income','Entrada'],['transfer','Mis cuentas'],['refund','Devolución']] as const).map(([value,name])=><button type="button" key={value} className={kind===value?'active':''} aria-pressed={kind===value} onClick={()=>setKind(value)}>{name}</button>)}</div>
  <label className="review-field"><span>Nombre</span><input aria-label={`Comercio de ${t.merchant}`} value={merchant} maxLength={200} onChange={e=>setMerchant(e.target.value)}/></label>
  <label className="review-field"><span>Importe</span><input aria-label="Importe" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
  <label className="review-field"><span>Cuenta</span><select aria-label={`Cuenta de ${t.merchant}`} value={bank} onChange={e=>setBank(e.target.value)}>{Array.from(new Set([...accounts,bank])).map(a=><option key={a}>{a}</option>)}</select></label>
  <label className="review-field"><span>Categoría</span><select aria-label={`Categoría de ${t.merchant}`} value={category} onChange={e=>setCategory(e.target.value)}>{Array.from(new Set([...(kind==='income'?['Nómina','Venta','Otros']:categories),category])).map(c=><option key={c}>{c}</option>)}</select></label>
  <div className="review-field review-date"><span>Fecha y hora</span><div><input aria-label="Fecha" type="date" value={date} onChange={e=>setDate(e.target.value)}/><input aria-label="Hora" type="time" value={time} onChange={e=>setTime(e.target.value)}/></div></div>
  {askOwn&&<fieldset className="review-own"><legend>¿Es una transferencia entre tus cuentas?</legend><label><input type="radio" name={`own-${t.id}`} checked={ownDecision===true} onChange={()=>setOwnDecision(true)}/> Sí</label><label><input type="radio" name={`own-${t.id}`} checked={ownDecision===false} onChange={()=>setOwnDecision(false)}/> No</label></fieldset>}
  {(ownDecision===true||kind==='transfer')&&<label className="review-field"><span>La otra cuenta</span><select aria-label="La otra cuenta" value={otherAccount} onChange={e=>setOtherAccount(e.target.value)}><option value="">Elige una cuenta</option>{Array.from(new Set([...accounts,...(data?.profile.ownAccounts?.map(a=>a.alias)??[])])).filter(a=>a!==bank).map(a=><option key={a} value={a}>{a}</option>)}</select></label>}
  {suggestion&&<label className="review-field"><span>¿Es un reembolso de un gasto?</span><select aria-label="Vincular reembolso" value={refundId} onChange={e=>setRefundId(e.target.value)}><option value="">No vincular</option><option value={suggestion.id}>{suggestion.merchant} · {money(suggestion.amountCents)}</option></select></label>}
  <label className="review-balance"><span>{kind==='income'||kind==='refund'?'Sumar al saldo':'Descontar del saldo'} de {bank}</span><Toggle checked={deduct} onChange={e=>setDeduct(e.target.checked)}/></label>
  {t.rawText&&<p className="review-raw">{t.rawText}</p>}
  <div className="review-actions"><button className="review-discard" onClick={()=>{onDelete(t.id);onClose();}}><Trash2 size={17}/> Descartar</button><button className="primary" disabled={!validAmount||!date||kind==='transfer'&&!otherAccount||askOwn&&ownDecision===undefined&&kind!=='transfer'||ownDecision===true&&!otherAccount} onClick={confirm}><Check size={18}/> Confirmar</button></div>
 </div>;
}
export default function PendingReview({items,onBack,...rest}:Props){
 const latest=items.map(t=>t.date).sort().at(-1)??new Date().toISOString().slice(0,10);
 const [selected,setSelected]=useState(latest),[open,setOpen]=useState<string|null>(null);
 const dayItems=items.filter(t=>t.date===selected),batch=dayItems.filter(t=>!uncertain(t,rest.data));
 const date=new Date(`${selected}T12:00:00`),dayName=date.toLocaleDateString('es-ES',{weekday:'long',day:'numeric'});
 const active=items.find(t=>t.id===open);
 return <div className="review-page" aria-label="Por revisar"><header className="review-head"><button className="icon-button" aria-label="Volver" onClick={onBack}><ArrowLeft/></button><h1>Revisar</h1><span className="review-count">{items.length}</span></header>
  {items.length?<><DayStrip review month={selected.slice(0,7)} items={items} selected={selected} onSelect={setSelected} isDoubt={t=>uncertain(t,rest.data)}/><div className="review-day-head"><h2>{dayName[0].toUpperCase()+dayName.slice(1)}</h2><span>{dayItems.length} por revisar</span></div>
   {dayItems.length?<ul className="review-list">{dayItems.map(t=>{const doubt=uncertain(t,rest.data),incoming=t.direction==='in'||t.type==='income'||t.type==='refund';return <li key={t.id}><button className="review-row" onClick={()=>setOpen(t.id)}>{doubt?<span className="review-badge doubt">?</span>:<MerchantBadge t={t} className={'review-badge '+(incoming?'incoming':'outgoing')}>{incoming?<ArrowDownLeft size={22}/>:<ArrowUpRight size={22}/>}</MerchantBadge>}<span className="review-row-main"><span className={`review-kind ${doubt?'doubt':incoming?'incoming':'outgoing'}`}>{label(t,doubt)}</span><strong>{t.merchant}</strong><small>{t.bank}{t.time?` · ${t.time}`:''}</small></span><strong className={`review-amount ${incoming?'incoming':doubt?'doubt':'outgoing'}`}>{doubt?'':incoming?'+':'−'}{money(t.amountCents)}</strong><ChevronRight size={18}/></button></li>;})}</ul>:<div className="review-no-day">No hay avisos pendientes este día.</div>}
   {batch.length>0&&<div className="review-footer"><button className="primary" onClick={()=>batch.forEach(t=>{const {pending:_p,skipBalance:_s,...restItem}=t;rest.onConfirm({...restItem,status:'confirmed',...(t.skipBalance?{skipBalance:true}:{})});})}>Confirmar los {batch.length} del día {date.getDate()}</button></div>}
  </>:<section className="review-empty"><Check size={28}/><h2>Todo revisado</h2><p>No hay movimientos pendientes.</p><button className="primary" onClick={onBack}>Volver a Gastos</button></section>}
  <Sheet className="review-sheet" opened={!!active} onBackdropClick={()=>setOpen(null)}>{active&&<Editor key={active.id} t={active} {...rest} onClose={()=>setOpen(null)}/>}</Sheet>
 </div>;
}

import {useLayoutEffect,useRef} from 'react';
import {type Transaction,dayAmount,money,today} from './domain';

export default function DayStrip({month,items,selected,onSelect,review=false,isDoubt=()=>false}:{month:string;items:Transaction[];selected:string;onSelect:(date:string)=>void;review?:boolean;isDoubt?:(item:Transaction)=>boolean}){
 const strip=useRef<HTMLDivElement>(null),current=today();
 const [year,m]=month.split('-').map(Number);
 const totals=new Map<string,number>();
 for(const item of items)if(item.type==='expense'&&(review||item.date.startsWith(month))&&(!review||item.direction!=='in'&&!isDoubt(item)))totals.set(item.date,(totals.get(item.date)??0)+item.amountCents);
 const anchor=review?(items.map(item=>item.date).sort().at(-1)??current):current;
 const earliest=review?(items.map(item=>item.date).sort()[0]??anchor):anchor;
 const start=new Date(`${earliest}T12:00:00`);start.setDate(start.getDate()-(start.getDay()+6)%7-28);
 const end=new Date(`${anchor}T12:00:00`);end.setDate(end.getDate()+35);
 const reviewDays=Math.round((end.getTime()-start.getTime())/86400000)+1;
 const dates=review?Array.from({length:reviewDays},(_,i)=>{const d=new Date(start);d.setDate(d.getDate()+i);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}):Array.from({length:new Date(year,m,0).getDate()},(_,i)=>`${month}-${String(i+1).padStart(2,'0')}`);
 useLayoutEffect(()=>{
  const container=strip.current;if(!container)return;
  let index=0;
  if(review){index=dates.indexOf(selected)-(new Date(`${selected}T12:00:00`).getDay()+6)%7;}
  else if(current.startsWith(month)){const day=Number(current.slice(8,10));index=day-1-(new Date(year,m-1,day).getDay()+6)%7;}
  const first=container.children[0] as HTMLElement|undefined,card=container.children[Math.max(0,index)] as HTMLElement|undefined;
  if(first&&card)container.scrollLeft=card.offsetLeft-first.offsetLeft;
 },[month,current,review,review?anchor:'']);
 return <div ref={strip} className="day-strip" role="group" aria-label={review?'Días de la semana':'Días del mes'}>{dates.map(date=>{
  const d=new Date(`${date}T12:00:00`),day=d.getDate(),amount=totals.get(date)??0;
  const fullDay=d.toLocaleDateString('es-ES',{weekday:'long'});
  return <button key={date} type="button" className={`day-strip-card${date===current&&!review?' is-today':''}${date>current?' is-future':''}${selected===date?' is-selected':''}${review&&amount?' has-pending':''}`} data-today={date===current} aria-label={`${fullDay[0].toUpperCase()+fullDay.slice(1)} ${day} de ${d.toLocaleDateString('es-ES',{month:'long'})}: ${money(amount)}`} aria-pressed={selected===date} onClick={()=>onSelect(date)}><span className="day-strip-weekday">{'DLMXJVS'[d.getDay()]}</span><strong>{day}</strong><span className="day-strip-amount">{amount?(review&&amount<1000?`${(amount/100).toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2})}€`:dayAmount(amount)):'·'}</span></button>;
 })}</div>;
}

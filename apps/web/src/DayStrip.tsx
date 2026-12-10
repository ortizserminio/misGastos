import {useLayoutEffect,useRef} from 'react';
import {type Transaction,dayAmount,money,today} from './domain';

export default function DayStrip({month,items,selected,onSelect}:{month:string;items:Transaction[];selected:string;onSelect:(date:string)=>void}){
 const strip=useRef<HTMLDivElement>(null);
 const current=today();
 const [year,m]=month.split('-').map(Number);
 const days=new Date(year,m,0).getDate();
 const totals=new Map<string,number>();
 for(const item of items)if(item.type==='expense'&&item.date.startsWith(month))totals.set(item.date,(totals.get(item.date)??0)+item.amountCents);
 useLayoutEffect(()=>{
  const container=strip.current;if(!container)return;
  // Opens on the current week, Monday to Sunday; other months start on day 1.
  let target=0;
  if(current.startsWith(month)){
   const day=Number(current.slice(8,10)),monday=Math.max(1,day-(new Date(year,m-1,day).getDay()+6)%7);
   const first=container.children[0] as HTMLElement|undefined,card=container.children[monday-1] as HTMLElement|undefined;
   // offsetLeft stays in the strip's own units, unaffected by the page zoom.
   if(first&&card)target=card.offsetLeft-first.offsetLeft;
  }
  container.scrollLeft=target;
 },[month,current]);
 return <div ref={strip} className="day-strip" role="group" aria-label="Días del mes">{Array.from({length:days},(_,index)=>{
  const day=index+1,date=`${month}-${String(day).padStart(2,'0')}`;
  const weekday=new Date(year,m-1,day).getDay();
  const amount=totals.get(date)??0;
  const fullDay=new Date(year,m-1,day).toLocaleDateString('es-ES',{weekday:'long'});
  return <button key={date} type="button" className={`day-strip-card${date===current?' is-today':''}${date>current?' is-future':''}${selected===date?' is-selected':''}`} data-today={date===current} aria-label={`${fullDay[0].toUpperCase()+fullDay.slice(1)} ${day} de ${new Date(year,m-1,day).toLocaleDateString('es-ES',{month:'long'})}: ${money(amount)}`} aria-pressed={selected===date} onClick={()=>onSelect(date)}><span className="day-strip-weekday">{'DLMXJVS'[weekday]}</span><strong>{day}</strong><span className="day-strip-amount">{amount?dayAmount(amount):'·'}</span></button>;
 })}</div>;
}

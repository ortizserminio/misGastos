// @vitest-environment jsdom
import {render,screen,fireEvent,within} from '@testing-library/react';
import {describe,it,expect,vi} from 'vitest';
import DayStrip from './DayStrip';
import {type Transaction,today} from './domain';

const expense=(date:string,amountCents:number):Transaction=>({id:'a',type:'expense',amountCents,merchant:'Tienda',bank:'Efectivo',category:'Otros',date,source:'manual'});

describe('DayStrip',()=>{
 it('renders every day with compact expense totals and excludes income',()=>{
  render(<DayStrip month="2026-12" items={[expense('2026-12-10',28556),{...expense('2026-12-10',9000),type:'income'}]} selected="" onSelect={()=>{}}/>);
  const group=screen.getByRole('group',{name:'Días del mes'});
  expect(within(group).getAllByRole('button')).toHaveLength(31);
  expect(within(group).getByRole('button',{name:/Jueves 10 de diciembre/}).textContent).toContain('286€');
  expect(within(group).getByRole('button',{name:/Viernes 11 de diciembre/}).textContent).toContain('·');
 });
 it('marks today and calls back with the selected date',()=>{
  const current=today(),onSelect=vi.fn();
  render(<DayStrip month={current.slice(0,7)} items={[]} selected={current} onSelect={onSelect}/>);
  const button=screen.getByRole('button',{pressed:true});
  expect(button.className).toContain('is-today');
  fireEvent.click(button);expect(onSelect).toHaveBeenCalledWith(current);
 });
});

// @vitest-environment jsdom
import {it,expect,vi} from 'vitest';
import {render,screen,fireEvent,within} from '@testing-library/react';
import PendingReview from './PendingReview';
import {emptyData,type Transaction} from './domain';

const pending=(id:string,date:string,amountCents:number):Transaction=>({id,type:'expense',amountCents,merchant:id,bank:'N26',category:'Otros',date,source:'shortcut',pending:true});

it('shows only the selected day and confirms its eligible notices together',()=>{
 const onConfirm=vi.fn();
 render(<PendingReview items={[pending('A','2026-12-09',100),pending('B','2026-12-09',200),pending('C','2026-12-10',300)]} accounts={['N26']} categories={['Otros']} onConfirm={onConfirm} onDelete={()=>{}} onBack={()=>{}}/>);
 expect(screen.getByText('C')).toBeTruthy();
 const days=screen.getByRole('group',{name:'Días de la semana'});
 fireEvent.click(within(days).getByRole('button',{name:/Miércoles 9 de diciembre/}));
 expect(screen.getByText('A')).toBeTruthy();expect(screen.getByText('B')).toBeTruthy();expect(screen.queryByText('C')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Confirmar los 2 del día 9'}));
 expect(onConfirm).toHaveBeenCalledTimes(2);
 expect(onConfirm.mock.calls.map(([t])=>t.id)).toEqual(['A','B']);
 expect(onConfirm.mock.calls.every(([t])=>t.pending===undefined&&t.status==='confirmed')).toBe(true);
});
it('excludes undecided own-account transfers from the batch',()=>{
 const onConfirm=vi.fn(),data=emptyData();data.profile.ownerName='Ester Ortiz';
 const doubt={...pending('Duda','2026-12-09',5000),channel:'transfer' as const,merchant:'Transferencia a Ester Ortiz'};
 render(<PendingReview items={[pending('Gasto','2026-12-09',100),doubt]} data={data} accounts={['N26']} categories={['Otros']} onConfirm={onConfirm} onDelete={()=>{}} onBack={()=>{}}/>);
 fireEvent.click(screen.getByRole('button',{name:'Confirmar los 1 del día 9'}));
 expect(onConfirm).toHaveBeenCalledTimes(1);expect(onConfirm.mock.calls[0][0].id).toBe('Gasto');
});

it('keeps the question mark even when the uncertain name has a logo',()=>{
 const data=emptyData();data.profile.ownerName='Mango';
 const doubt={...pending('Mango','2026-12-09',5000),channel:'transfer' as const};
 const {container}=render(<PendingReview items={[pending('Zara','2026-12-09',100),doubt]} data={data} accounts={['N26']} categories={['Otros']} onConfirm={vi.fn()} onDelete={vi.fn()} onBack={vi.fn()}/>);
 expect(container.querySelector('.review-badge img')?.getAttribute('src')).toBe('/logos/zara.webp');
 expect(container.querySelector('.review-badge.doubt')?.textContent).toBe('?');
 expect(container.querySelectorAll('img')).toHaveLength(1);
});

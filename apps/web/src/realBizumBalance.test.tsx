// @vitest-environment jsdom
import {it,expect} from 'vitest';
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
// @ts-expect-error The API module is JavaScript and is exercised by its Node tests.
import {parseNotification} from '../api/shortcut.mjs';
import PendingReview from './PendingReview';
import {accountBalance,type Asset} from './assets';
import type {Transaction} from './domain';

it('a real sent Bizum reduces N26 by 50 cents only after review with deduction enabled',()=>{
 const parsed=parseNotification({app:'N26',titulo:'',subtitulo:'',texto:'ha recibido tu Bizum de 0,50 €'});
 expect(parsed).toMatchObject({kind:'expense',direction:'out',channel:'bizum',amountCents:50,merchant:'Bizum enviado'});
 const asset:Asset={id:'n26',type:'Cuenta',bank:'N26',name:'N26',color:'#174B47',notes:'',valuations:[],openingBalance:{date:'2026-12-10',valueCents:2043}};
 const pending:Transaction={id:'real-bizum',type:'expense',direction:parsed!.direction,channel:parsed!.channel,amountCents:parsed!.amountCents,merchant:parsed!.merchant,bank:'N26',category:'Otros',date:'2026-12-10',source:'shortcut',pending:true};
 expect(accountBalance(asset,[pending])).toBe(2043);
 let confirmed:Transaction|undefined;
 const view=render(<PendingReview items={[pending]} accounts={['N26']} categories={['Otros']} onConfirm={t=>{confirmed=t;}} onDelete={()=>{}} onBack={()=>{}}/>);
 expect(screen.getByText('Bizum enviado')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:/Gasto · Bizum.*Bizum enviado/i}));
 fireEvent.click(screen.getByRole('button',{name:'Confirmar'}));
 expect(confirmed).toMatchObject({type:'expense',direction:'out',amountCents:50,bank:'N26',status:'confirmed'});
 expect(accountBalance(asset,[confirmed!])).toBe(1993);
 cleanup();
 confirmed=undefined;
 render(<PendingReview items={[pending]} accounts={['N26']} categories={['Otros']} onConfirm={t=>{confirmed=t;}} onDelete={()=>{}} onBack={()=>{}}/>);
 fireEvent.click(screen.getByRole('button',{name:/Gasto · Bizum.*Bizum enviado/i}));
 fireEvent.click(screen.getByRole('checkbox'));
 fireEvent.click(screen.getByRole('button',{name:'Confirmar'}));
 expect((confirmed as Transaction|undefined)?.skipBalance).toBe(true);
 expect(accountBalance(asset,[confirmed!])).toBe(2043);
 view.unmount();
});

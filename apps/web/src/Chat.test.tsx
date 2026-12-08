// @vitest-environment jsdom
import React from 'react';
import {afterEach,describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,cleanup,waitFor} from '@testing-library/react';
import Chat,{plain,askChat,draftsToTransactions} from './Chat';
import {emptyData,validTransaction,validateBackup,mergeTransactions} from './domain';

afterEach(cleanup);
const ok=(body:unknown,status=200)=>Promise.resolve(new Response(JSON.stringify(body),{status}));

describe('Chat',()=>{
 it('rejects malformed drafts before they can become saved transactions',async()=>{
  const drafts=[{type:'transfer',amountCents:100,merchant:'Ahorro',bank:'N26',toAccount:'N26',category:'Transferencia',date:'2026-02-30'},{type:'expense',amountCents:100000000,merchant:'Exceso',bank:'N26',category:'Otros',date:'2026-12-01'}];
  const result=await askChat('token',[],(()=>ok({reply:'Listo',drafts})) as unknown as typeof fetch);
  expect(result.drafts).toEqual([]);
 });
 it('converts an accepted draft into a transaction that survives backup and sync validation',()=>{
  const items=draftsToTransactions([{type:'transfer',amountCents:100,merchant:'Ahorro',bank:'N26',toAccount:'BBVA',category:'Transferencia',date:'2026-12-01'}],false);
  expect(validTransaction(items[0])).toBe(true);
  expect(validateBackup(JSON.stringify({...emptyData(),transactions:items})).transactions).toHaveLength(1);
  expect(mergeTransactions([],items)).toHaveLength(1);
 });
 it('shows the local assistant when there is no cloud session',()=>{
  render(<Chat fallback={<p>Asistente básico</p>}/>);
  expect(screen.getByText('Asistente básico')).toBeTruthy();
 });
 it('sends the conversation with the session token and shows the answer',async()=>{
  const fetcher=vi.fn((..._args:Parameters<typeof fetch>)=>ok({reply:'Llevas **72,50 €** en gastos.',remaining:29}));
  render(<Chat getToken={async()=>'token-de-prueba'} fallback={<p>básico</p>} fetcher={fetcher as unknown as typeof fetch}/>);
  expect(screen.getByText(/IA gratuita de Google/)).toBeTruthy(); // notice visible before the first question
  fireEvent.click(screen.getByRole('button',{name:'¿Cómo voy este mes?'}));
  expect(await screen.findByText('Llevas 72,50 € en gastos.')).toBeTruthy();
  expect(screen.getByText('Te quedan 29 preguntas hoy.')).toBeTruthy();
  const [url,init]=fetcher.mock.calls[0];
  expect(url).toBe('/api/chat');
  expect((init?.headers as Record<string,string>).Authorization).toBe('Bearer token-de-prueba');
  expect(JSON.parse(String(init?.body))).toEqual({messages:[{role:'user',content:'¿Cómo voy este mes?'}]});
 });
 it('falls back to the local assistant when the server has no AI key',async()=>{
  const fetcher=()=>ok({error:'ai_not_configured',message:'no'},503);
  render(<Chat getToken={async()=>'token'} fallback={<p>Asistente básico</p>} fetcher={fetcher as unknown as typeof fetch}/>);
  fireEvent.change(screen.getByLabelText('Tu pregunta'),{target:{value:'hola'}});
  fireEvent.click(screen.getByRole('button',{name:'Enviar pregunta'}));
  expect(await screen.findByText('Asistente básico')).toBeTruthy();
  expect(screen.getByText(/aún no está activado/)).toBeTruthy();
 });
 it('shows server errors such as the daily limit and keeps the question',async()=>{
  const fetcher=()=>ok({error:'daily_limit',message:'Has llegado al límite de 30 preguntas por hoy.'},429);
  render(<Chat getToken={async()=>'token'} fallback={<p>básico</p>} fetcher={fetcher as unknown as typeof fetch}/>);
  fireEvent.change(screen.getByLabelText('Tu pregunta'),{target:{value:'¿Y en ocio?'}});
  fireEvent.keyDown(screen.getByLabelText('Tu pregunta'),{key:'Enter'});
  await waitFor(()=>expect(screen.getByRole('alert').textContent).toMatch(/límite de 30/));
  expect(screen.getByText('¿Y en ocio?')).toBeTruthy();
 });
 it('shows prepared movements and records them or sends them to Revisar only when asked',async()=>{
  const drafts=[{type:'expense',amountCents:25000,merchant:'Reloj',bank:'BBVA',category:'Compras',date:'2026-12-01'},{type:'income',amountCents:2050,merchant:'Bizum Ana',bank:'N26',category:'Otros',date:'2026-12-01'},{type:'expense',amountCents:300,merchant:'Café',bank:'N26',category:'Restauración',date:'2026-12-01'}];
  const fetcher=vi.fn(()=>ok({reply:'Te he preparado 3 movimientos.',remaining:28,drafts:[...drafts,{type:'expense',amountCents:-5,merchant:'Malo',bank:'N26',category:'Otros',date:'2026-12-01'}]}));
  const onRecord=vi.fn();
  render(<Chat getToken={async()=>'token'} fallback={<p>básico</p>} fetcher={fetcher as unknown as typeof fetch} onRecord={onRecord}/>);
  fireEvent.change(screen.getByLabelText('Tu pregunta'),{target:{value:'Apunta 250 € en BBVA, reloj'}});
  fireEvent.click(screen.getByRole('button',{name:'Enviar pregunta'}));
  expect(await screen.findByText('3 movimientos listos para apuntar')).toBeTruthy();
  expect(screen.queryByText('Malo')).toBeNull(); // invalid drafts from the server are ignored
  expect(onRecord).not.toHaveBeenCalled(); // nothing is saved by itself
  fireEvent.click(screen.getByRole('button',{name:'Quitar Café'}));
  fireEvent.click(screen.getByRole('button',{name:'Mandar a revisar'}));
  expect(onRecord).toHaveBeenCalledTimes(1);
  const [items,review]=onRecord.mock.calls[0];
  expect(review).toBe(true);
  expect(items.map((t:any)=>[t.merchant,t.amountCents,t.bank,t.pending,t.source])).toEqual([['Reloj',25000,'BBVA',true,'manual'],['Bizum Ana',2050,'N26',true,'manual']]);
  expect(screen.getByText(/Enviados a Revisar/)).toBeTruthy();
  expect(screen.queryByRole('button',{name:'Apuntar'})).toBeNull();
 });
 it('records prepared movements straight away with Apuntar',async()=>{
  const fetcher=()=>ok({reply:'Listo.',drafts:[{type:'transfer',amountCents:10000,merchant:'Ahorro',bank:'N26',toAccount:'BBVA',category:'Transferencia',date:'2026-12-01'}]});
  const onRecord=vi.fn();
  render(<Chat getToken={async()=>'token'} fallback={<p>básico</p>} fetcher={fetcher as unknown as typeof fetch} onRecord={onRecord}/>);
  fireEvent.change(screen.getByLabelText('Tu pregunta'),{target:{value:'Pasa 100 € de N26 a BBVA'}});
  fireEvent.click(screen.getByRole('button',{name:'Enviar pregunta'}));
  fireEvent.click(await screen.findByRole('button',{name:'Apuntar'}));
  const [[items,review]]=onRecord.mock.calls;
  expect(review).toBe(false);expect(items[0]).toMatchObject({type:'transfer',bank:'N26',toAccount:'BBVA',category:'Transferencia'});expect(items[0].pending).toBeUndefined();
  expect(screen.getByText(/Apuntado/)).toBeTruthy();
  await waitFor(()=>expect(document.activeElement).toBe(screen.getByText(/Apuntado/)));
 });
 it('keeps the card actionable when saving fails',async()=>{
  const fetcher=()=>ok({reply:'Listo.',drafts:[{type:'expense',amountCents:100,merchant:'Pan',bank:'N26',category:'Otros',date:'2026-12-01'}]});
  render(<Chat getToken={async()=>'token'} fallback={<p>básico</p>} fetcher={fetcher as unknown as typeof fetch} onRecord={()=>{throw Error('No se pudo guardar');}}/>);
  fireEvent.click(screen.getByRole('button',{name:'¿Cómo voy este mes?'}));
  fireEvent.click(await screen.findByRole('button',{name:'Apuntar'}));
  expect(screen.getByRole('alert').textContent).toBe('No se pudo guardar');
  expect(screen.getByRole('button',{name:'Apuntar'})).toBeTruthy();
 });
 it('turns light Markdown into plain text',()=>{
  expect(plain('## Resumen\n* **Ocio**: 20 €\n- Bar: 5 €')).toBe('Resumen\n• Ocio: 20 €\n• Bar: 5 €');
 });
});

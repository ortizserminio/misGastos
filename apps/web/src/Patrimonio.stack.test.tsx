// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it} from 'vitest';
import {cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import Patrimonio from './Patrimonio';
import type {Asset} from './assets';
import {today,type Transaction} from './domain';
const assets:Asset[]=[{id:'one',type:'Cuenta',bank:'N26',name:'N26',color:'#174B47',notes:'',valuations:[],openingBalance:{date:'2026-01-01',valueCents:10000}},{id:'two',type:'Cuenta',bank:'BBVA',name:'BBVA',color:'#123D82',notes:'',valuations:[],openingBalance:{date:'2026-01-01',valueCents:20000}}];
const transactions:Transaction[]=[{id:'a',type:'income',amountCents:5000,merchant:'Nómina N26',bank:'N26',category:'Otros',date:today(),source:'manual'},{id:'b',type:'expense',amountCents:1200,merchant:'Compra BBVA',bank:'BBVA',category:'Compras',date:today(),source:'manual'}];
function view(){return render(<Patrimonio assets={assets} transactions={transactions} onSave={()=>{}} onBack={()=>{}}/>)}
afterEach(cleanup);
it('brings a rear card forward and switches its movements and summary',()=>{view();fireEvent.click(screen.getByRole('button',{name:'Mostrar importes'}));fireEvent.click(screen.getByRole('button',{name:'Ver BBVA'}));expect(screen.getByRole('button',{name:'Ver BBVA'}).getAttribute('aria-pressed')).toBe('true');const section=screen.getByRole('heading',{name:'Movimientos · BBVA'}).closest('section')!;expect(within(section).getByText('Compra BBVA')).toBeTruthy();expect(within(section).queryByText('Nómina N26')).toBeNull();expect(within(section).getByText('12,00 €')).toBeTruthy();});
it('edits the selected card',()=>{view();fireEvent.click(screen.getByRole('button',{name:'Ver BBVA'}));fireEvent.click(screen.getByRole('button',{name:'Actualizar saldo'}));expect(screen.getAllByDisplayValue('BBVA').length).toBeGreaterThan(0);});
it('masks every displayed amount',()=>{view();expect(screen.queryByText(/212,00 €|150,00 €|12,00 €|50,00 €/)).toBeNull();fireEvent.click(screen.getByRole('button',{name:'Ver BBVA'}));expect(screen.queryByText('12,00 €')).toBeNull();});
it('changes card with arrow keys',()=>{view();fireEvent.keyDown(screen.getByRole('button',{name:'Ver N26'}),{key:'ArrowRight'});expect(screen.getByRole('button',{name:'Ver BBVA'}).getAttribute('aria-pressed')).toBe('true');fireEvent.keyDown(screen.getByRole('button',{name:'Ver BBVA'}),{key:'ArrowLeft'});expect(screen.getByRole('button',{name:'Ver N26'}).getAttribute('aria-pressed')).toBe('true');});

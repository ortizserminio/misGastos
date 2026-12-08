// @vitest-environment jsdom
import React,{useState} from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import Patrimonio from './Patrimonio';
import type {Asset} from './assets';

const base:Asset={id:'fund',type:'Inversión',bank:'',name:'Cartera',color:'#252525',notes:'',valuations:[{date:'2026-01-01',valueCents:0}],holdings:[{symbol:'AAPL',name:'Apple',quantity:2}]};
function View(){const [assets,setAssets]=useState([base]);return <Patrimonio assets={assets} transactions={[]} onSave={setAssets} onBack={()=>{}} getToken={async()=> 'valid-token'}/>;}
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('shows live euro value, searches, adds and removes a holding',async()=>{
 vi.stubGlobal('fetch',vi.fn(async (url:string)=>new Response(JSON.stringify(url.includes('search=')?{results:[{symbol:'MSFT',name:'Microsoft'}]}:{quotes:{AAPL:{price:100,currency:'USD',priceEur:90,change:2,changePct:2,prevClose:98,time:1},MSFT:{price:50,currency:'USD',priceEur:45,change:1,changePct:2,prevClose:49,time:1}},}),{status:200})));
 render(<View/>);fireEvent.click(screen.getByRole('button',{name:'Mostrar importes'}));
 await waitFor(()=>expect(screen.getAllByText(/180,00/).length).toBeGreaterThan(0));
 fireEvent.click(screen.getByRole('button',{name:'Añadir valor'}));fireEvent.change(screen.getByLabelText('Buscar valor'),{target:{value:'micro'}});
 await waitFor(()=>expect(screen.getByRole('button',{name:'Microsoft · MSFT'})).toBeTruthy(),{timeout:1000});
 fireEvent.click(screen.getByRole('button',{name:'Microsoft · MSFT'}));fireEvent.click(screen.getByRole('button',{name:'Participaciones'}));fireEvent.change(screen.getByLabelText('Participaciones'),{target:{value:'1,5'}});fireEvent.click(screen.getByRole('button',{name:'Guardar posición'}));
 await waitFor(()=>expect(screen.getByText('Microsoft')).toBeTruthy());fireEvent.click(screen.getByRole('button',{name:'Borrar MSFT'}));expect(screen.queryByText('Microsoft')).toBeNull();
});
it.each([{status:502,body:{error:'unavailable'},message:'No se ha podido buscar. Inténtalo de nuevo.'},{status:200,body:{results:[]},message:'No hay resultados para «micro»'}])('distinguishes search response $status',async({status,body,message})=>{vi.stubGlobal('fetch',vi.fn(async(url:string)=>new Response(JSON.stringify(url.includes('search=')?body:{quotes:{},}),{status:url.includes('search=')?status:200})));render(<View/>);fireEvent.click(screen.getByRole('button',{name:'Añadir valor'}));fireEvent.change(screen.getByLabelText('Buscar valor'),{target:{value:'micro'}});await waitFor(()=>expect(screen.getByText(message)).toBeTruthy(),{timeout:1500});});
it.each([{current:100,sign:'negative',amount:'1000,00'},{current:150,sign:'positive',amount:'1500,00'}])('saves invested money and shows $sign return',async({current,sign,amount})=>{
 const saved=vi.fn();
 vi.stubGlobal('fetch',vi.fn(async(url:string)=>new Response(JSON.stringify(url.includes('search=')?{results:[{symbol:'MSFT',name:'Microsoft'}]}:url.includes('history=')?{closeEur:130}:{quotes:{MSFT:{price:current,currency:'EUR',priceEur:current,change:0,changePct:0,prevClose:current,time:1}}}),{status:200})));
 render(<Patrimonio assets={[{...base,holdings:[]}]} transactions={[]} onSave={saved} onBack={()=>{}} getToken={async()=> 'valid-token'}/>);
 fireEvent.click(screen.getByRole('button',{name:'Mostrar importes'}));fireEvent.click(screen.getByRole('button',{name:'Añadir valor'}));fireEvent.change(screen.getByLabelText('Buscar valor'),{target:{value:'micro'}});
 fireEvent.click(await screen.findByRole('button',{name:'Microsoft · MSFT'}));fireEvent.change(screen.getByLabelText('Dinero invertido'),{target:{value:'1300'}});
 await waitFor(()=>expect(screen.getByRole('button',{name:'Guardar posición'}).hasAttribute('disabled')).toBe(false));fireEvent.click(screen.getByRole('button',{name:'Guardar posición'}));
 const next=saved.mock.lastCall?.[0][0] as Asset;expect(next.holdings?.[0]).toMatchObject({quantity:10,investedCents:130000});expect(next.holdings?.[0].buyDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
 cleanup();render(<Patrimonio assets={[next]} transactions={[]} onSave={()=>{}} onBack={()=>{}} getToken={async()=> 'valid-token'}/>);fireEvent.click(screen.getByRole('button',{name:'Mostrar importes'}));
 await waitFor(()=>expect(document.querySelector('.pat-holding-numbers strong')?.textContent?.replace(/[.\s\u00a0]/g,'')).toContain(amount));expect(document.querySelector(`.pat-holding-numbers .${sign}`)).toBeTruthy();
});

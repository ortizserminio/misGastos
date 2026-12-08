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
 vi.stubGlobal('fetch',vi.fn(async (url:string)=>new Response(JSON.stringify(url.includes('search=')?{results:[{symbol:'MSFT',name:'Microsoft'}]}:{quotes:{AAPL:{price:100,change:2,changePct:2,prevClose:98,time:1},MSFT:{price:50,change:1,changePct:2,prevClose:49,time:1}},eurRate:.9}),{status:200})));
 render(<View/>);fireEvent.click(screen.getByRole('button',{name:'Mostrar importes'}));
 await waitFor(()=>expect(screen.getAllByText(/180,00/).length).toBeGreaterThan(0));
 fireEvent.click(screen.getByRole('button',{name:'Añadir valor'}));fireEvent.change(screen.getByLabelText('Buscar valor'),{target:{value:'micro'}});
 await waitFor(()=>expect(screen.getByRole('button',{name:'Microsoft · MSFT'})).toBeTruthy(),{timeout:1000});
 fireEvent.click(screen.getByRole('button',{name:'Microsoft · MSFT'}));fireEvent.change(screen.getByLabelText('Participaciones'),{target:{value:'1,5'}});fireEvent.click(screen.getByRole('button',{name:'Guardar posición'}));
 await waitFor(()=>expect(screen.getByText('Microsoft')).toBeTruthy());fireEvent.click(screen.getByRole('button',{name:'Borrar MSFT'}));expect(screen.queryByText('Microsoft')).toBeNull();
});
it('shows the configuration notice',async()=>{vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({error:'quotes_unconfigured',message:'Falta configurar los precios en directo.'}),{status:503})));render(<View/>);await waitFor(()=>expect(screen.getByText('Los precios en directo no están configurados todavía.')).toBeTruthy());});
it.each([{status:502,body:{error:'unavailable'},message:'No se ha podido buscar. Inténtalo de nuevo.'},{status:200,body:{results:[]},message:'No hay resultados para «micro»'}])('distinguishes search response $status',async({status,body,message})=>{vi.stubGlobal('fetch',vi.fn(async(url:string)=>new Response(JSON.stringify(url.includes('search=')?body:{quotes:{},eurRate:1}),{status:url.includes('search=')?status:200})));render(<View/>);fireEvent.click(screen.getByRole('button',{name:'Añadir valor'}));fireEvent.change(screen.getByLabelText('Buscar valor'),{target:{value:'micro'}});await waitFor(()=>expect(screen.getByText(message)).toBeTruthy(),{timeout:1500});});

// @vitest-environment jsdom
import {render,fireEvent} from '@testing-library/react';
import {describe,it,expect} from 'vitest';
import {categoryIcon} from './icons';
import {MovementList} from './components';

describe('Solar category icons',()=>{
 it('renders known and custom categories as SVGs',()=>{
  for(const name of ['Transporte','Una categoría nueva']){
   const Icon=categoryIcon(name);
   const {container,unmount}=render(<Icon/>);
   expect(container.querySelector('svg.icon')).not.toBeNull();
   unmount();
  }
 });
 it('uses the category icon for grouped movements',()=>{
  const {container}=render(<MovementList grouped items={[{id:'one',type:'expense',amountCents:100,merchant:'Tienda de barrio',bank:'Banco',category:'Transporte',date:'2026-12-10',source:'manual'}]}/>);
  const circle=container.querySelector('.round-icon');
  expect(circle?.textContent).toBe('');
  expect(circle?.querySelector('svg.icon-bus-01')).not.toBeNull();
 });
 it('tints the badge with the category colour, the user\'s own if set',()=>{
  const item={id:'one',type:'expense' as const,amountCents:100,merchant:'Tienda de barrio',bank:'Banco',category:'Transporte',date:'2026-12-10',source:'manual' as const};
  const {container,rerender}=render(<MovementList grouped items={[item]}/>);
  const badge=()=>container.querySelector<HTMLElement>('.round-icon.cat-icon')!;
  expect(badge().style.getPropertyValue('--cat')).toBe('#2F6690');
  rerender(<MovementList grouped items={[item]} categoryColors={{Transporte:'#123456'}}/>);
  expect(badge().style.getPropertyValue('--cat')).toBe('#123456');
  rerender(<MovementList grouped items={[{...item,type:'income'}]}/>);
  expect(container.querySelector('.cat-icon')).toBeNull();
 });
});

it('restores the category after a failed logo and retries for a new merchant',()=>{
 const item={id:'one',type:'expense' as const,amountCents:100,merchant:'Zara',bank:'Banco',category:'Transporte',date:'2026-12-10',source:'manual' as const};
 const {container,rerender}=render(<MovementList grouped items={[item]}/>);
 const image=()=>container.querySelector('img')!;
 expect(image().getAttribute('src')).toBe('/logos/zara.webp');
 fireEvent.error(image());
 expect(image()).toBeNull();
 expect(container.querySelector('.cat-icon svg.icon-bus-01')).toBeTruthy();
 rerender(<MovementList grouped items={[{...item,merchant:'Mango'}]}/>);
 expect(image().getAttribute('src')).toBe('/logos/mango.webp');
});

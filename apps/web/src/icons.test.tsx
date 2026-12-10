// @vitest-environment jsdom
import {render} from '@testing-library/react';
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
  const {container}=render(<MovementList grouped items={[{id:'one',type:'expense',amountCents:100,merchant:'Zara',bank:'Banco',category:'Transporte',date:'2026-12-10',source:'manual'}]}/>);
  const circle=container.querySelector('.round-icon');
  expect(circle?.textContent).toBe('');
  expect(circle?.querySelector('svg.icon-bus-bold-duotone')).not.toBeNull();
 });
});

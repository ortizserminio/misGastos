import React from 'react';
import {createRoot} from 'react-dom/client';
import Root from './cloud/Root';
import {App as KonstaApp} from 'konsta/react';
import './konsta.css';
import './tokens.css';
import './styles.css';
import './hierarchy.css';
import './home-compact.css';
import {applyTheme} from './theme';
try{applyTheme(localStorage.getItem('misgastos-theme'));}catch{applyTheme('pino');}
// En «Automático», la app cambia en cuanto el iPhone pasa a claro u oscuro.
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>applyTheme(document.documentElement.dataset.theme));
createRoot(document.getElementById('root')!).render(<React.StrictMode><KonstaApp theme="ios" safeAreas><Root/></KonstaApp></React.StrictMode>);
// iOS Safari ignores user-scalable=no; blocking its gesture events keeps pinch zoom off.
for(const type of ['gesturestart','gesturechange','gestureend'])document.addEventListener(type,e=>e.preventDefault(),{passive:false});
if(import.meta.env.PROD&&'serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});

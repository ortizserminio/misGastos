import {readFileSync} from 'node:fs';
const home=readFileSync(new URL('../apps/web/src/home-compact.css',import.meta.url),'utf8');
const base=readFileSync(new URL('../apps/web/src/styles.css',import.meta.url),'utf8');
if(/html\s*\{\s*zoom\s*:/.test(base))throw Error('El zoom global reduce el móvil');
for(const [name,rule] of [['hoja de movimientos',/\.home-movements\{[^}]*margin:0 -20px;[^}]*border-radius:32px 32px 0 0/],['barra flotante',/\.bottom-nav\{[^}]*bottom:calc\(24px \+ env\(safe-area-inset-bottom\)\);[^}]*min-height:64px/],['reserva inferior',/\.app-shell main\{padding-bottom:calc\(104px \+ env\(safe-area-inset-bottom\)\)/],['acciones',/\.home-actions\{[^}]*grid-template-columns:repeat\(4,1fr\)/]])if(!rule.test(home))throw Error('Falta '+name);
console.log('Portada y barra flotante: medidas comprobadas.');

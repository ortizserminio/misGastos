import {readFileSync} from 'node:fs';
const tokens=readFileSync('apps/web/src/tokens.css','utf8');
const home=readFileSync('apps/web/src/home-compact.css','utf8');
const expected=[['fuente nativa',/--font-ui:-apple-system,BlinkMacSystemFont,"SF Pro Text","SF Pro Display"/],['cifras tabulares',/--font-num:var\(--font-ui\)/]];
for(const [name,rule] of expected)if(!rule.test(tokens))throw Error('Falta '+name);
for(const [name,rule] of [['título de 34px',/\.home-page>h1\{font-size:34px;line-height:41px;letter-spacing:-\.02em;font-weight:700/],['importe de 34px',/\.home-spend-top strong\{[^}]*font-size:34px;line-height:40px;font-weight:700;font-variant-numeric:tabular-nums/],['texto de movimiento',/\.grouped \.movement-info strong\{font-size:16px;font-weight:500/],['navegación de 11px',/\.nav-item\{[^}]*font-size:11px/]])if(!rule.test(home))throw Error('Falta '+name);
console.log('Tipografía de portada y cifras: comprobadas.');

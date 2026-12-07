import fs from 'node:fs';
const css=fs.readFileSync('apps/web/src/tokens.css','utf8');
const luminance=hex=>{const rgb=hex.slice(1).match(/.{2}/g).slice(0,3).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
const ratio=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
const mix=(a,b,percent)=>'#'+a.slice(1).match(/.{2}/g).map((channel,i)=>Math.round(parseInt(channel,16)*percent/100+parseInt(b.slice(1).match(/.{2}/g)[i],16)*(1-percent/100)).toString(16).padStart(2,'0')).join('');
let failed=0;
for(const name of ['pino','violeta','cobalto','menta']){const block=css.match(new RegExp(`\\[data-theme="${name}"\\]\\{([^}]+)\\}`))?.[1];if(!block)throw Error(`Falta el tema ${name}`);const tokens=Object.fromEntries([...block.matchAll(/--([\w-]+):(#(?:[\da-f]{6}|[\da-f]{8}))/gi)].map(m=>[m[1],m[2]]));for(const [fg,bg,min] of [['ink','surface',4.5],['ink-2','surface',4.5],['muted','surface',4.5],['primary','surface',4.5],['positive','surface',4.5],['negative','surface',4.5],['ink','bg',4.5],['border-control','surface',3],['primary','primary-soft',3],['surface','bg',1.12],['surface-2','bg',1.12],['surface-2','surface',1.12]]){const a=tokens[`color-${fg}`],b=tokens[`color-${bg}`];if(!a||!b)throw Error(`${name}: falta ${fg} o ${bg}`);const value=ratio(a,b);if(value<min){console.error(`${name}: ${fg}/${bg} ${value.toFixed(2)} < ${min}`);failed++;}}console.log(`${name}: contrastes comprobados`);}
for(const name of ['pino','violeta','cobalto','menta']){
 const block=css.match(new RegExp(`\\[data-theme="${name}"\\]\\{([^}]+)\\}`))?.[1];
 const tokens=Object.fromEntries([...block.matchAll(/--([\w-]+):(#(?:[\da-f]{6}|[\da-f]{8}))/gi)].map(m=>[m[1],m[2]]));
 for(const [percent,foreground] of [[10,'ink'],[55,'ink']]){
  const background=mix(tokens['color-primary'],tokens['color-surface'],percent);
  const value=ratio(tokens[`color-${foreground}`],background);
  if(value<4.5){console.error(`${name}: calendario ${percent}%/${foreground} ${value.toFixed(2)} < 4.5`);failed++;}
 }
}
if(failed)process.exitCode=1;
const hexTokens=block=>Object.fromEntries([...block.matchAll(/--([\w-]+):(#(?:[\da-f]{6}|[\da-f]{8}))/gi)].map(m=>[m[1],m[2]]));
const dark=css.match(/html\.dark\[data-theme\]\{([^}]+)\}/)?.[1];
if(!dark)throw Error('Falta el modo oscuro');
for(const name of ['pino','violeta','cobalto','menta']){
 const own=css.match(new RegExp(String.raw`html\.dark\[data-theme="${name}"\]\{([^}]+)\}`))?.[1]??'';
 if(name!=='pino'&&!own)throw Error(`Falta ${name} oscuro`);
 const darkTokens={...hexTokens(dark),...hexTokens(own)};
 for(const [fg,bg] of [['ink','surface'],['ink-2','surface'],['muted','surface'],['primary','surface'],['positive','surface'],['negative','surface'],['ink','bg'],['on-primary','primary']]){
  const a=darkTokens[`color-${fg}`],b=darkTokens[`color-${bg}`];if(!a||!b)throw Error(`${name} oscuro: falta ${fg} o ${bg}`);
  const value=ratio(a,b);if(value<4.5){console.error(`${name} oscuro: ${fg}/${bg} ${value.toFixed(2)} < 4.5`);failed++;}
 }
 console.log(`${name} oscuro: contrastes comprobados`);
}
if(failed)process.exitCode=1;

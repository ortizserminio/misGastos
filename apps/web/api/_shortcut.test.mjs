import test from 'node:test';
import assert from 'node:assert/strict';
import { cents, isoDate, input, parseNotification, aviso } from './shortcut.mjs';
import handler,{hashToken} from './shortcut.mjs';

test('rejects a personal token without Bearer', async () => {
  const oldFetch=globalThis.fetch,oldUrl=process.env.SUPABASE_URL,oldKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_URL='https://example.test';process.env.SUPABASE_SERVICE_ROLE_KEY='test-key';
  const token='personal-token-123456789012345';
  globalThis.fetch=async url=>{assert.match(String(url),new RegExp(hashToken(token)));return {ok:true,status:200,text:async()=>JSON.stringify([{user_id:'user-1'}])};};
  const res={status(code){this.code=code;return this;},setHeader(){return this;},json(body){this.body=body;return this;}};
  try{await handler({method:'GET',url:'/api/shortcut/health',headers:{authorization:token}},res);assert.equal(res.code,401);}finally{globalThis.fetch=oldFetch;if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl;if(oldKey===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=oldKey;}
});

test('one shortcut routes Wallet, bank notifications and empty payloads', async () => {
  const oldFetch=globalThis.fetch,oldUrl=process.env.SUPABASE_URL,oldKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_URL='https://example.test';process.env.SUPABASE_SERVICE_ROLE_KEY='test-key';
  const inserted=[];
  globalThis.fetch=async (url,options={})=>{
    const path=String(url);
    let rows=[];
    if(path.includes('rpc/bump_shortcut_usage'))return {ok:true,status:200,text:async()=> '1'};
    if(path.includes('rpc/cleanup_shortcut_text'))return {ok:true,status:204,text:async()=> ''};
    if(path.includes('user_data?'))return {ok:true,status:200,text:async()=>JSON.stringify([{data:{profile:{shortcutBanks:['BBVA']}}}])};
    if(path.includes('shortcut_tokens?')) rows=[{user_id:'user-1'}];
    else if(options.method==='POST'&&path.endsWith('/shortcut_events')) {
      const row=JSON.parse(options.body);inserted.push(row);rows=[row];
    }
    return {ok:true,status:200,text:async()=>JSON.stringify(rows)};
  };
  const send=async body=>{
    const res={status(code){this.code=code;return this;},setHeader(){return this;},json(value){this.body=value;return this;}};
    await handler({method:'POST',url:'/api/shortcut',headers:{authorization:'Bearer personal-token-123456789012345'},body},res);
    return res;
  };
  try {
    const wallet=await send({importe:'12,50 €',comercio:'Mercadona',tarjeta:'N26 Visa',banco:' ',app:' ',titulo:' ',subtitulo:' ',texto:' '});
    assert.equal(wallet.code,201);assert.equal(inserted[0].origin,'wallet');assert.equal(inserted[0].merchant,'Mercadona');assert.equal(inserted[0].bank,'N26 Visa');
    const notification=await send({importe:' ',comercio:'',tarjeta:'',banco:'',app:'BBVA',titulo:'Pago con tarjeta',subtitulo:'',texto:'Has pagado 12,50 € en MERCADONA'});
    assert.equal(notification.code,201);assert.equal(inserted[1].origin,'notificacion');assert.equal(inserted[1].bank,'BBVA');assert.equal(inserted[1].merchant,'MERCADONA');
    assert.deepEqual(parseNotification({app:'BBVA',titulo:'Pago con tarjeta',subtitulo:'',texto:'Has pagado 12,50 € en MERCADONA'}),{kind:'expense',direction:'out',channel:'card',amountCents:1250,merchant:'MERCADONA',bank:'BBVA'});
    const empty=await send({importe:' ',comercio:' ',tarjeta:' ',banco:' ',app:' ',titulo:' ',subtitulo:' ',texto:' '});
    assert.equal(empty.code,200);assert.equal(empty.body.ignored,true);assert.equal(inserted.length,2);
    const oldWallet=await send({importe:'3,20 €',comercio:'Tienda antigua'});
    assert.equal(oldWallet.code,201);assert.equal(inserted[2].origin,'wallet');
    const oldNotification=await send({origen:'notificacion',app:'BBVA',titulo:'Pago con tarjeta',texto:'Has pagado 4,50 € en FARMACIA'});
    assert.equal(oldNotification.code,201);assert.equal(inserted[3].origin,'notificacion');
  } finally {globalThis.fetch=oldFetch;if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl;if(oldKey===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=oldKey;}
});

test('recognizes the bank in notification text when app is missing',()=>{
 assert.equal(parseNotification({app:'',titulo:'Compra',subtitulo:'',texto:'Has pagado 12,00 € en TIENDA con tu tarjeta BBVA'})?.bank,'BBVA');
 assert.equal(parseNotification({app:'',titulo:'Compra',subtitulo:'',texto:'Has pagado 12,00 € en TIENDA'})?.bank,'Banco');
});

test('accepts amounts as the iPhone Wallet sends them', () => {
  for (const [raw, expected] of [['12,50 €', 1250], ['€12.50', 1250], ['1.234,56 €', 123456], [12.5, 1250], ['-9,00 €', 900], ['2,5', 250]]) assert.equal(cents(raw), expected);
  assert.throws(() => cents('abc'), /Importe no válido/);
});
test('accepts usual date formats and falls back to today', () => {
  assert.equal(isoDate('23/9/2026'), '2026-09-23');
  assert.equal(isoDate('2026-09-23T14:55:00+02:00'), '2026-09-23');
  assert.equal(isoDate('texto raro'), new Date().toISOString().slice(0, 10));
});
test('only the amount is required; the rest has safe defaults', () => {
  const value = input(JSON.stringify({ importe: '3,20 €' }));
  assert.equal(value.amountCents, 320);
  assert.equal(value.merchant, 'Apple Pay');
  assert.match(value.eventId, /^auto-/);
});
test('reads bank movements and ignores informational notifications', () => {
  const parse = (texto, titulo = '') => parseNotification({ app: 'N26', titulo, subtitulo: '', texto });
  assert.deepEqual(parse('Has pagado 23,40 € en MERCADONA'), { kind: 'expense', direction: 'out', channel: 'card', amountCents: 2340, merchant: 'MERCADONA', bank: 'N26' });
  assert.equal(parse('-12,99 € Vinted', 'Pago con tarjeta')?.amountCents, 1299);
  assert.deepEqual(parse('Has recibido un Bizum de 20,00 € de Juan'), { kind: 'income', direction: 'in', channel: 'bizum', amountCents: 2000, merchant: 'Bizum de Juan', bank: 'N26' });
  assert.equal(parse('+150,00 € Transferencia recibida')?.kind, 'income');
  assert.equal(parse('Tu código de verificación es 123456'), null);
  assert.equal(parse('Tu saldo disponible es 1.234,56 €'), null);
  assert.equal(parse('Has pagado 1.234,56 € en TIENDA')?.amountCents, 123456);
});
// Wording of several banks (synthetic examples, no personal data). The bank is the app the automation listens to.
test('reads notifications from any bank', () => {
  const p = (app, texto, titulo = '') => parseNotification({ app, titulo, subtitulo: '', texto });
  const cases = [
    // [app, título, texto, tipo, céntimos, comercio]
    ['N26', '', 'Tu pago de 0,50 € a MNE*95018532Moneynet_S se ha procesado correctamente.', 'expense', 50, 'MNE*95018532Moneynet_S'],
    ['N26', '', 'Tu pago de 1.234,56 € a AMAZON EU SARL se ha procesado correctamente.', 'expense', 123456, 'AMAZON EU SARL'],
    ['BBVA', 'Compra con tarjeta', 'Compra con tarjeta ...1234 de 23,40 EUR en MERCADONA el 07/12', 'expense', 2340, 'MERCADONA'],
    ['BBVA', 'Bizum', 'Juan Pérez te ha enviado un Bizum de 20,00 €', 'income', 2000, 'Bizum de Juan Pérez'],
    ['BBVA', '', 'Has enviado un Bizum de 10,00 € a Ana', 'expense', 1000, 'Bizum a Ana'],
    ['BBVA', 'Recibo', 'Recibo de Netflix: 9,99 €', 'expense', 999, 'Netflix'],
    ['Trade Republic', 'Pago con tarjeta', '12,50 € en Vinted', 'expense', 1250, 'Vinted'],
    ['Trade Republic', '', 'Has recibido 2,15 € de intereses', 'income', 215, 'intereses'],
    ['Trade Republic', 'Ingreso recibido', 'Te han hecho una transferencia de 100,00 €', 'income', 10000, 'Transferencia recibida'],
    ['Revolut', '', 'Has pagado 5 € en Bar Pepe a las 13:00', 'expense', 500, 'Bar Pepe'],
    ['Revolut', '', 'You paid €23.40 at Mercadona', 'expense', 2340, 'Mercadona'],
    ['Revolut', '', 'You received €20 from John', 'income', 2000, 'John'],
    ['CaixaBank', 'Wallapop', '-7,00 €', 'expense', 700, 'Wallapop'],
    ['Santander', '', 'Se ha realizado una compra de 30,00 EUR en LEROY MERLIN con tu tarjeta', 'expense', 3000, 'LEROY MERLIN'],
    ['ING', '', 'Devolución de 15,99 € de AMAZON', 'income', 1599, 'AMAZON'],
    // "a tu Bizum" / "por Bizum" talk about the channel, not who is on the other side.
    ['BBVA', 'Bizum', 'Has enviado 15,00 € a tu Bizum', 'expense', 1500, 'Bizum enviado'],
    ['N26', '', 'Has recibido 15,00 € de Juan Pérez por Bizum', 'income', 1500, 'Bizum de Juan Pérez'],
    ['BBVA', 'Bizum', 'Has enviado 15,00 € por Bizum a Ana', 'expense', 1500, 'Bizum a Ana'],
    ['BBVA', '', 'Has recibido 40,00 € en tu cuenta de LUIS GARCIA', 'income', 4000, 'LUIS GARCIA'],
  ];
  for (const [app, titulo, texto, kind, amountCents, merchant] of cases) assert.deepEqual(p(app, texto, titulo), { kind, direction: kind === 'income' ? 'in' : 'out', channel: /bizum/i.test(`${titulo} ${texto}`) ? 'bizum' : /transferencia/i.test(`${titulo} ${texto}`) ? 'transfer' : /retirada|cajero/i.test(`${titulo} ${texto}`) ? 'cash' : /recibo/i.test(`${titulo} ${texto}`) ? 'direct_debit' : /tarjeta|pago|pagad|compra|paid|purchase/i.test(`${titulo} ${texto}`) ? 'card' : 'other', amountCents, merchant, bank: app }, `${app}: ${texto}`);
  // Mentions money but nothing moved, or is the Wallet copy of a payment the Wallet shortcut already sends.
  for (const texto of ['Tu código de compra es 123456 para 20,00 €', 'Tu pago de 5,00 € en BAR ha sido rechazado', 'Orden ejecutada: compra de 2 acciones por 300,00 €', 'Saveback de 1,25 €', 'Tu saldo es 1.000,00 €', 'MNE* 95018532Moneynet_S. Elche, Alicante. 0,50 €', 'Sin importe'])
    assert.equal(p('Banco', texto), null, texto);
});
test('classifies card, Bizum, transfers, refunds, cash and denied operations', () => {
 const cases=[
  ['BBVA','Pago de 12,50 EUR en Mercadona','out','card'],
  ['BBVA','Has enviado 15 EUR por Bizum a Juan','out','bizum'],
  ['N26','Has recibido 15 EUR de Juan por Bizum','in','bizum'],
  ['BBVA','Transferencia enviada de 60 EUR a Maria Lopez','out','transfer'],
  ['N26','Transferencia recibida de 60 EUR de Ester Ortiz','in','transfer'],
  ['Trade Republic','Devolucion de 20 EUR de Amazon','in','other'],
  ['BBVA','Retirada en cajero de 50 EUR','out','cash'],
 ];
 for(const [app,texto,direction,channel] of cases){const result=parseNotification({app,titulo:'',subtitulo:'',texto});assert.equal(result?.direction,direction,texto);assert.equal(result?.channel,channel,texto);}
 assert.equal(parseNotification({app:'BBVA',titulo:'',subtitulo:'',texto:'Operacion denegada de 12 EUR'}),null);
});
test('aviso is a short sentence ready to show in a notification', () => {
  assert.equal(aviso('expense', 50, 'MNE*95018532Moneynet_S'), 'Gasto · −0,50 € · Moneynet S · por revisar');
  assert.equal(aviso('income', 123456, 'Bizum de Juan'), 'Entrada · +1.234,56 € · Bizum de Juan · por revisar');
});
test('real N26, Trade Republic and Sabadell notifications preserve direction and counterpart',()=>{
 const cases=[
  ['N26','Tu pago de 257,86 € a Ryanair se ha procesado correctamente.','expense','out','card',25786,'Ryanair'],
  ['N26','Acabas de recibir 129.00 € de IVAN M.F. a través de Bizum.','income','in','bizum',12900,'Bizum de IVAN M.F.'],
  ['Trade Republic','Gastaste 2,27 € en Dia.','expense','out','card',227,'Dia'],
  ['N26','Ivan M.F. ha recibido 250,00 € por Bizum','expense','out','bizum',25000,'Bizum a Ivan M.F.'],
  ['N26','Ivan M.F. ha recibido tu Bizum de 250,00 €','expense','out','bizum',25000,'Bizum a Ivan M.F.'],
  ['N26','Bizum enviado: Ivan M.F. ha recibido 250,00 €','expense','out','bizum',25000,'Bizum a Ivan M.F.'],
  ['N26','Has recibido 100,00 € de Esterly Ortiz Serminio por transferencia','income','in','transfer',10000,'Esterly Ortiz Serminio'],
  ['N26','Has recibido 250,00 € de Esterly Ortiz Serminio por transferencia','income','in','transfer',25000,'Esterly Ortiz Serminio'],
  ['N26','ha recibido tu Bizum de 0,50 €','expense','out','bizum',50,'Bizum enviado'],
  ['Sabadell','Has recibido un Bizum de 0,50 EUR de Esterly O.S. por Prueba.','income','in','bizum',50,'Bizum de Esterly O.S.'],
 ];
 for(const [app,texto,kind,direction,channel,amountCents,merchant] of cases)assert.deepEqual(parseNotification({app,titulo:'',subtitulo:'',texto}),{kind,direction,channel,amountCents,merchant,bank:app},texto);
 assert.equal(parseNotification({app:'Wallet',titulo:'Ryanair Check-In',subtitulo:'',texto:'257,86 €'}),null);
 assert.equal(parseNotification({app:'Wallet',titulo:'Dia',subtitulo:'',texto:'2,27 €'}),null);
 assert.match(aviso('expense',50,'Bizum enviado'),/^Gasto · −0,50 €/);
 assert.match(aviso('income',12900,'Bizum de IVAN M.F.'),/^Entrada · \+129,00 €/);
});


test('Trade Republic confirmation is ignored in either order; distinct merchants stay separate', async () => {
  const oldFetch=globalThis.fetch, oldUrl=process.env.SUPABASE_URL, oldKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_URL='https://example.test'; process.env.SUPABASE_SERVICE_ROLE_KEY='test-key';
  const confirmation={origen:'notificacion',app:'Trade Republic',titulo:'Confirma el pago',texto:'Por favor confirma el pago online con tu tarjeta: 534,97 ? en UNIVERSIDAD MIGUEL HERNANDEZ'};
  const payment={origen:'notificacion',app:'Trade Republic',titulo:'Universidad Miguel Hern?ndez De Elche',texto:'Gastaste 534,97 ? en Universidad Miguel Hern?ndez De Elche.'};
  const uppercase={origen:'notificacion',app:'Trade Republic',titulo:'Pago con tarjeta',texto:'Gastaste 534,97 ? en UNIVERSIDAD MIGUEL HERNANDEZ.'};
  const send=async body=>{const res={status(code){this.code=code;return this;},setHeader(){return this;},json(value){this.body=value;return this;}};await handler({method:'POST',url:'/api/shortcut',headers:{authorization:'Bearer personal-token-123456789012345'},body},res);return res;};
  try {
    assert.equal(parseNotification(confirmation),null);
    for (const order of [[confirmation,payment],[payment,confirmation],[uppercase,payment]]) {
      const rows=[];
      globalThis.fetch=async (url,options={})=>{
        const path=String(url), method=options.method??'GET'; let result=[];
        if(path.includes('rpc/bump_shortcut_usage'))return {ok:true,status:200,text:async()=> '1'};
        if(path.includes('rpc/cleanup_shortcut_text'))return {ok:true,status:204,text:async()=> ''};
        if(path.includes('shortcut_tokens?'))result=[{user_id:'user-1'}];
        else if(path.includes('user_data?'))result=[{data:{profile:{shortcutBanks:['Trade Republic']}}}];
        else if(path.includes('shortcut_events?')&&method==='GET')result=path.includes('amount_cents=eq.')?rows:rows.filter(r=>r.event_id===new URL(path).searchParams.get('event_id')?.slice(3));
        else if(path.endsWith('/shortcut_events')&&method==='POST'){const row={...JSON.parse(options.body),created_at:new Date().toISOString()};rows.push(row);result=[row];}
        else if(path.includes('shortcut_events?')&&method==='PATCH'){Object.assign(rows.find(r=>path.includes(encodeURIComponent(r.event_id))),JSON.parse(options.body));}
        return {ok:true,status:200,text:async()=>JSON.stringify(result)};
      };
      const results=[];for(const item of order)results.push(await send(item));
      if(order.includes(confirmation)) assert.equal(results.find(r=>r.body.ignored)?.code,200);
      else assert.equal(results[1].body.duplicate,true);
      assert.equal(rows.length,1);
      assert.equal(rows[0].amount_cents,53497);
      assert.equal(rows[0].merchant,'Universidad Miguel Hern?ndez De Elche');
      const distinct=await send({...payment,titulo:'Librer?a Central',texto:'Gastaste 534,97 ? en Librer?a Central.'});
      assert.equal(distinct.code,201);assert.equal(rows.length,2);
    }
  } finally {globalThis.fetch=oldFetch;if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl;if(oldKey===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=oldKey;}
});

test('bank advertising never becomes a movement', () => {
  const p = (texto, titulo = '') => parseNotification({ app: 'N26', titulo, subtitulo: '', texto });
  for (const texto of [
    'Participa antes del 6 de enero para optar a ganar hasta 5.000 € con tus compras. Se aplican términos y condiciones.',
    'Tienes un préstamo preconcedido de 5.000 €. Pídelo y recibe el ingreso hoy.',
    'Has recibido una oferta de préstamo de 5.000 €',
    'Solicita tu préstamo de 3.000 € y recibe el dinero en tu cuenta',
    'Consigue 50 € por cada compra de tus amigos',
    'Invita a un amigo y recibirás un abono de 30 €',
    'Compra de 50 € o más y te devolvemos una parte',
    'Fracciona tu compra de 120,00 € en Zara en 3 plazos',
    'Domicilia tu nómina y llévate 300 €',
    'Paga tus compras a plazos desde 60 €',
    'Get up to €500 when you sent money abroad',
  ]) assert.equal(p(texto), null, texto);
  assert.equal(p('Recibe hasta 5.000 € en tu cuenta', 'Pago de tu préstamo'), null);
});
test('real movements survive words that also appear in advertising', () => {
  const p = texto => parseNotification({ app: 'BBVA', titulo: '', subtitulo: '', texto });
  for (const [texto, kind, amountCents] of [
    ['Has pagado 120,00 € en ZARA. Fracciona tu compra en 3 plazos', 'expense', 12000],
    ['Gastaste 5,00 € en SORTEO NAVIDAD.', 'expense', 500],
    ['Recibo de préstamo: 230,00 €', 'expense', 23000],
    ['Se ha abonado tu préstamo de 5.000 € en tu cuenta', 'income', 500000],
    ['Compra con tarjeta ...1234 de 23,40 EUR en LA OFERTA el 07/12', 'expense', 2340],
    ['Tu pago de 9,00 € a PROMOCION CULTURAL se ha procesado correctamente.', 'expense', 900],
    ['Has recibido 5.000 € de JUAN PEREZ', 'income', 500000],
  ]) { const r = p(texto); assert.equal(r?.kind, kind, texto); assert.equal(r?.amountCents, amountCents, texto); }
});
test('a transfer someone else received is money going out', () => {
  for (const titulo of ['', 'Transferencia enviada']) assert.deepEqual(parseNotification({ app: 'N26', titulo, subtitulo: '', texto: 'Esterly Ortiz Serminio ha recibido tu transferencia de 390 €' }), { kind: 'expense', direction: 'out', channel: 'transfer', amountCents: 39000, merchant: 'Esterly Ortiz Serminio', bank: 'N26' });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { cents, isoDate, input, parseNotification } from './shortcut.mjs';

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
  assert.deepEqual(parse('Has pagado 23,40 € en MERCADONA'), { kind: 'expense', amountCents: 2340, merchant: 'MERCADONA', bank: 'N26' });
  assert.equal(parse('-12,99 € Vinted', 'Pago con tarjeta')?.amountCents, 1299);
  assert.deepEqual(parse('Has recibido un Bizum de 20,00 € de Juan'), { kind: 'income', amountCents: 2000, merchant: 'Bizum de Juan', bank: 'N26' });
  assert.equal(parse('+150,00 € Transferencia recibida')?.kind, 'income');
  assert.equal(parse('Tu código de verificación es 123456'), null);
  assert.equal(parse('Tu saldo disponible es 1.234,56 €'), null);
  assert.equal(parse('Has pagado 1.234,56 € en TIENDA')?.amountCents, 123456);
});

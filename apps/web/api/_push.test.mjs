import test from 'node:test';
import assert from 'node:assert/strict';
import { sendPush } from './_push.mjs';

const keys = ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'];
const withKeys = async fn => {
  const before = keys.map(key => process.env[key]);
  keys.forEach(key => { process.env[key] = 'test'; });
  try { await fn(); } finally { keys.forEach((key, i) => { if (before[i] === undefined) delete process.env[key]; else process.env[key] = before[i]; }); }
};
test('without VAPID keys push is skipped', async () => {
  const before = keys.map(key => process.env[key]);
  keys.forEach(key => delete process.env[key]);
  try { assert.deepEqual(await sendPush('u', { title: 'misGastos' }, { supabase: () => { throw Error('called'); } }), { sent: 0, skipped: 'sin claves' }); }
  finally { keys.forEach((key, i) => { if (before[i] !== undefined) process.env[key] = before[i]; }); }
});
test('expired subscription is deleted and send failure is contained', async () => withKeys(async () => {
  const calls = [];
  const deps = { webPush: { setVapidDetails() {}, async sendNotification() { throw { statusCode: 410 }; } }, async supabase(path, options) { calls.push([path, options]); return options?.method === 'DELETE' ? null : [{ id: 'expired', endpoint: 'https://example.test', p256dh: 'p', auth: 'a' }]; } };
  assert.deepEqual(await sendPush('u', { title: 'misGastos', body: 'test', url: '/?ver=revisar', tag: 'e' }, deps), { sent: 0 });
  assert.equal(calls[1][1].method, 'DELETE');
}));

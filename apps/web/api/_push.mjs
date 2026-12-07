import * as webPush from 'web-push';
import { supabase } from './_supabase.mjs';

export async function sendPush(userId, { title, body, url, tag }, deps = { webPush, supabase }) {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject } = process.env;
  if (!publicKey || !privateKey || !subject) return { sent: 0, skipped: 'sin claves' };
  try {
    const deadline = Date.now() + 4000;
    deps.webPush.setVapidDetails(subject, publicKey, privateKey);
    const rows = await Promise.race([
      deps.supabase(`rest/v1/push_subscriptions?user_id=eq.${encodeURIComponent(userId)}&select=id,endpoint,p256dh,auth`),
      new Promise((_, reject) => setTimeout(() => reject(Error('timeout')), 4000)),
    ]);
    const payload = JSON.stringify({ title, body, url, tag });
    const results = await Promise.race([Promise.all(rows.map(async row => {
      try {
        await deps.webPush.sendNotification({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, payload, { TTL: 86400, urgency: 'high', timeout: 3500 });
        return 1;
      } catch (error) {
        if (error.statusCode === 404 || error.statusCode === 410) {
          await deps.supabase(`rest/v1/push_subscriptions?id=eq.${encodeURIComponent(row.id)}&user_id=eq.${encodeURIComponent(userId)}`, { method: 'DELETE' }).catch(() => {});
        }
        return 0;
      }
    })), new Promise(resolve => setTimeout(() => resolve([]), Math.max(0, deadline - Date.now())))]);
    return { sent: results.reduce((sum, n) => sum + n, 0) };
  } catch { return { sent: 0 }; }
}

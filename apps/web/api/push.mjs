import { json } from './_supabase.mjs';
export default function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'method_not_allowed' });
  return json(res, 200, { publicKey: process.env.VAPID_PUBLIC_KEY || null });
}

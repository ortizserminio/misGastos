import { createHash } from 'node:crypto';
import { json, ApiError, fail, supabase, sendError } from './_supabase.mjs';
import { sendPush } from './_push.mjs';

// Wallet may send "12,50 €", "€12.50", "1.234,56 €" or a number; keep only the amount.
export function cents(value) {
  let raw = typeof value === 'number' ? String(value) : String(value ?? '').replace(/[^\d.,-]/g, '');
  raw = raw.replace(/^-/, '');
  const comma = raw.lastIndexOf(','), dot = raw.lastIndexOf('.');
  if (comma > dot) raw = raw.replace(/\./g, '').replace(',', '.');
  else if (comma >= 0) raw = raw.replace(/,/g, '');
  else if (/^\d{1,3}(\.\d{3})+$/.test(raw)) raw = raw.replace(/\./g, '');
  if (!/^\d+(\.\d+)?$/.test(raw)) fail(`Importe no válido: «${String(value ?? '').slice(0, 40)}».`);
  const amount = Math.round(Number(raw) * 100);
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 99999999) fail('Importe fuera de rango.');
  return amount;
}
// Any usual date format is accepted; anything else falls back to today instead of rejecting the payment.
export function isoDate(value) {
  const today = new Date().toISOString().slice(0, 10);
  if (typeof value !== 'string' || !value.trim()) return today;
  const s = value.trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/), d = '';
  if (m) d = `${m[1]}-${m[2]}-${m[3]}`;
  else if ((m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/))) d = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const parsed = new Date(`${d}T12:00:00Z`);
  return d && Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === d ? d : today;
}
const optional = (value, max) => typeof value === 'string' && value.trim() ? value.trim().replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, max) : null;
export const hashToken = token => createHash('sha256').update(token).digest('hex');
// Each user has a personal token; only its SHA-256 is stored in shortcut_tokens.
async function userFor(req) {
  const header = (req.headers.authorization ?? '').trim();
  const supplied = /^bearer\s+/i.test(header) ? header.replace(/^bearer\s+/i, '').trim() : '';
  if (supplied.length < 20 || supplied.length > 200) throw new ApiError(401, 'unauthorized', 'Token no válido.');
  const rows = await supabase(`rest/v1/shortcut_tokens?token_hash=eq.${hashToken(supplied)}&select=user_id,token_hash`);
  if (!rows?.length) throw new ApiError(401, 'unauthorized', 'Token no válido.');
  const count = await supabase('rest/v1/rpc/bump_shortcut_usage', { method: 'POST', body: JSON.stringify({ p_hash: hashToken(supplied), p_limit: 60 }) });
  if (count < 0) throw new ApiError(429, 'rate_limit', 'Has llegado al l?mite de 60 avisos por hora para este dispositivo.');
  return rows[0].user_id;
}
export function input(body) {
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { fail('El cuerpo debe ser JSON.'); } }
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail('JSON no válido.');
  const amountCents = cents(body.importe);
  const merchant = optional(body.comercio, 200) ?? 'Apple Pay';
  const bank = optional(body.banco, 100);
  const card = optional(body.tarjeta, 200);
  const date = isoDate(body.fecha);
  // Without idEvento, retries of the same payment in the same minute still collapse into one expense.
  const eventId = optional(body.idEvento, 128) ?? `auto-${createHash('sha256').update(`${amountCents}|${merchant}|${bank ?? card ?? ''}|${new Date().toISOString().slice(0, 16)}`).digest('hex').slice(0, 32)}`;
  return { amountCents, merchant, bank, card, eventId, date };
}
function transaction(row) {
  return { id: row.event_id, type: row.kind === 'income' ? 'income' : 'expense', amountCents: row.amount_cents, merchant: row.merchant, bank: row.bank ?? '', category: 'Otros', date: row.occurred_at.slice(0, 10), source: 'shortcut', externalId: row.event_id, direction: row.direction ?? (row.kind === 'income' ? 'in' : 'out'), channel: row.channel ?? 'other', status: 'provisional', ...(row.parser ? { parser: row.parser } : {}) };
}

// Bank push notifications (any bank, Spanish or English) read by the iOS 27 "notification" automation.
const clean = s => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
const plain = s => clean(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const CONFIRM_PAYMENT = /\b(?:confirm(?:a|ar|e|acion)\s+(?:(?:el|la|tu|una?)\s+)?(?:pago|compra)|autoriza(?:r|cion)?\s+(?:(?:el|la|tu|una?)\s+)?(?:pago|compra)|aprueba(?:r)?\s+(?:(?:el|la|tu|una?)\s+)?(?:pago|compra)|verifica(?:r)?\s+(?:(?:el|la|tu|una?)\s+)?(?:pago|compra)|introduce\s+(?:el|tu)\s+codigo|pago\s+pendiente\s+de\s+confirmar)\b/i;
// Money is mentioned but nothing moved: security codes, declined payments, investment orders.
const NOT_MOVEMENT = /c[oó]digo|\bcode\b|\botp\b|\bpin\b|verifica|contrase[nñ]a|password|inici[ao] (?:de )?sesi[oó]n|\blog ?in\b|rechazad|denegad|declined|fallid|no se ha podido|no hemos podido|cancelad|bloquead|\borden\b|acciones|\betfs?\b|cripto|bitcoin|plan de inversi[oó]n|savings plan|saveback|redondeo|round.?up/i;
const INCOME = /recibid|recibir|has cobrado|te (?:ha|han) (?:enviado|mandado|hecho una transferencia|ingresado|devuelto|abonado|pagado)|ingreso|abono|abonad|devoluci[oó]n|devuelt|reembolso|n[oó]mina|intereses|dividendo|\breceived\b|\brefund|you got/i;
const EXPENSE = /pagad|\bpago\b|pagaste|compra|cargo|cobrad|\bcobro\b|gastad|gastaste|retirada|reintegro|cajero|domiciliaci[oó]n|\brecibo\b|enviad|transferencia (?:realizada|emitida)|suscripci[oó]n|\bspent\b|\bpaid\b|payment|purchase|withdraw|\bsent\b/i;
const AMOUNT = /([+\-−]\s?)?(?:(?:€|\beur\b)\s?(\d[\d.,']*\d|\d)|(\d[\d.,']*\d|\d)\s?(?:€|\beur\b|\beuros?\b|\?))/i;
// Advertising: loans, raffles, rewards. It mentions money and purchases, but describes something that could happen.
const PROMO = /\b(?:participa|sorteo|gana|ganar|ganaras|consigue|conseguir|llevate|invita|recibiras|te regalamos|te devolvemos|solicita(?:lo|r)?|pide(?:lo)?|fracciona(?:lo|r)?|financia(?:cion|lo|r)?|a plazos|en \d+ plazos|aprovecha|descubre|domicilia|oferta|promocion|promo|preconcedid[oa]|preaprobad[oa]|prestamos?|credito|tae|terminos y condiciones|pre-?approved|loan|offer|earn|win|invite|terms apply)\b/;
// An amount that is a limit or a condition ("hasta 5.000 €", "50 € o más") is never what was paid.
const LIMIT_BEFORE = /\b(?:hasta|desde|a partir de|maximo de|minimo de|up to|from)(?: (?:un|unos|los))?\s*$/, LIMIT_AFTER = /^\s*(?:o mas|or more)\b/;
// Wording banks only use once the money has moved; it wins over PROMO (a shop can be called «La Oferta»).
const MONEY = String.raw`(?:(?:€|\beur\b)\s?\d|\d[\d.,']*\s?(?:€|\?|eur))`;
const DONE = new RegExp(String.raw`\b(?:(?:has|acabas de) (?:pagado|pagar|enviado|enviar|recibido|recibir|gastado|gastar|cobrado|retirado)|gastaste|pagaste|enviaste|recibiste|you (?:paid|spent|sent|received))\s+(?:(?:un|una|tu)\s+(?:bizum|transferencia|pago)\s+de\s+)?${MONEY}|\bse ha (?:procesado|realizado|efectuado|cargado|cobrado|abonado|ingresado)\b|\bha recibido tu\b|\bte ha(?:n)? (?:enviado|mandado|hecho|ingresado|pagado|devuelto)\b|(?:^|\. )(?:compra|pago|cargo|recibo|adeudo)\b[^€]{0,60}?${MONEY}|(?:^|\s)[-−]\s?${MONEY}`);
// Where the counterpart's name ends: "… a AMAZON se ha procesado", "… en MERCADONA con tu tarjeta …1234".
const STOP = /\s(?:(?:por|v[ií]a|mediante|con) (?:bizum|transferencia)|se ha|se han|ha sido|han sido|fue|con (?:tu |la |su )?tarjeta|con apple pay|mediante|el d[ií]a|el \d+|a las \d+|por (?:un )?importe|desde tu|en tu cuenta|v[ií]a|on \d+|with)\b|[.;:!?…](?:\s|$)|,\s|\s[-–—|]\s|\s\(/i;
// Phrases that describe the movement rather than name who is on the other side.
const GENERIC = /^(?:tu|tus|has|te|se|ya|you|your|nuevo|nueva|new|pagos?|compras?|cargo|cobro|transferencia|bizum|movimiento|tarjeta|ingreso|abono|devoluci[oó]n|recibid[oa]|enviad[oa]|pagad[oa]|gasto|retirada|reintegro|domiciliaci[oó]n|recibo|payment|purchase|card|spent|paid|received|sent|refund)\b/i;
const cut = s => {const stop=s.search(STOP),part=clean(stop>=0?s.slice(0,stop):s).replace(/[;, :]+$/, '').replace(/(?<!\b[A-Z])\.$/i,'');return stop>=0&&s[stop]==='.'&&/\b[A-Z]$/i.test(part)?`${part}.`:part;};
// "a tu Bizum", "en tu cuenta": a leading preposition does not turn the user's own account into a counterpart.
const bare = s => s.replace(/^(?:(?:a|al|en|de|desde|por|to|at|from|in|into)\s+)+/i, '');
const usable = (s, app) => !!s && s.length >= 2 && s.length <= 80 && /[\p{L}\d]/u.test(s) && (s.match(/\d/g)?.length ?? 0) <= 12 && !GENERIC.test(bare(s)) && s.toLowerCase() !== clean(app).toLowerCase() && !AMOUNT.test(s);
function counterpart(text, amount, income, app) {
  const before = text.slice(0, amount.index), after = text.slice(amount.index + amount[0].length);
  const sender = clean(text.match(/^(?:.*?\.\s)?([\p{L}][\p{L} .'-]{1,60}?)\s+te (?:ha|han) (?:enviado|mandado|hecho)/iu)?.[1] ?? '');
  if (income && usable(sender, app)) return sender;
  // Most specific preposition first: "a las 13:00 en BAR" is about BAR.
  for (const prep of income ? ['de', 'desde', 'from'] : ['en', 'at', 'a', 'to', 'in', 'de']) {
    const near = after.match(new RegExp(`(?:^|\\s)${prep}\\s+(.+)`, 'i'))?.[1] ?? before.match(new RegExp(`(?:^|\\s)${prep}\\s+([^.:]+?)[.:]?\\s*$`, 'i'))?.[1];
    if (near && usable(cut(near), app)) return cut(near);
  }
  for (const candidate of [cut(after), cut(before.split(/[.:]\s/).filter(s => s.trim()).pop() ?? '')]) if (usable(candidate, app)) return candidate;
  return null;
}
export function parseNotification({ app, titulo, subtitulo, texto }) {
  const text = [titulo, subtitulo, texto].map(clean).filter(Boolean).join('. ').replace(/\.\.\s/g, '. ');
  if (!text || NOT_MOVEMENT.test(text) || CONFIRM_PAYMENT.test(plain(text))) return null;
  const amount = text.match(AMOUNT);
  if (!amount) return null;
  if (LIMIT_BEFORE.test(plain(text.slice(0, amount.index))) || LIMIT_AFTER.test(plain(text.slice(amount.index + amount[0].length)))) return null;
  if (PROMO.test(plain(text)) && !DONE.test(plain(text))) return null;
  // "Ana ha recibido tu Bizum / tu transferencia": the other person receives, so the money goes out.
  const sign = amount[1]?.trim(), otherReceives = /ha recibido tu transferencia/i.test(text) || (/ha recibido (?:tu\s+)?(?:bizum\s+de\s+)?\d/iu.test(text) && /bizum/i.test(text)), income = otherReceives ? false : sign ? sign === '+' : INCOME.test(text);
  if (!sign && !income && !otherReceives && !EXPENSE.test(text)) return null;
  let amountCents;
  try { amountCents = cents(amount[2] ?? amount[3]); } catch { return null; }
  const knownBanks = ['N26','BBVA','Santander','CaixaBank','ING','Revolut','Trade Republic','Openbank','Sabadell','Bankinter','Unicaja','Abanca','Kutxabank','Ibercaja','imagin','EVO','MyInvestor','Wise','Cajamar','Deutsche Bank'];
  const appName=optional(clean(app),100);
  const bank = appName && /\p{L}/u.test(appName) ? appName : knownBanks.find(name=>new RegExp(`(?<![\\p{L}\\p{N}])${name}(?![\\p{L}\\p{N}])`,'iu').test(text)) ?? 'Banco', who = otherReceives ? clean(text.match(/(?:^|[. ]+)(?:(?:bizum|transferencia) enviad[oa][:.]\s*)?([\p{L}][\p{L} .'-]{1,60}?)\s+ha recibido/iu)?.[1]) || null : counterpart(text, amount, income, bank);
  const merchant = /bizum/i.test(text) ? (who ? `Bizum ${income ? 'de' : 'a'} ${who}` : `Bizum ${income ? 'recibido' : 'enviado'}`) : who ?? (/transferencia|transfer/i.test(text) ? `Transferencia ${income ? 'recibida' : 'enviada'}` : bank);
  const channel = /bizum/i.test(text) ? 'bizum' : /apple pay/i.test(text) ? 'apple_pay' : /transferencia|transfer/i.test(text) ? 'transfer' : /retirada|reintegro|cajero|withdraw/i.test(text) ? 'cash' : /domiciliaci[oó]n|recibo/i.test(text) ? 'direct_debit' : /tarjeta|pago|pagad|compra|gastaste|paid|purchase/i.test(text) ? 'card' : 'other';
  return { kind: income ? 'income' : 'expense', direction: income ? 'in' : 'out', channel, amountCents, merchant: optional(merchant, 200) ?? bank, bank };
}
// One short sentence the shortcut (or a push) can show as is: "−0,50 € en Moneynet S".
const euros = c => `${Math.floor(c / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${String(c % 100).padStart(2, '0')} €`;
export const shortMerchant = m => clean(String(m).replace(/^[A-Z0-9]{2,8}\s?\*\s?/i, '').replace(/\d{5,}/g, ' ').replace(/_/g, ' ')) || clean(m);
export const aviso = (kind, amountCents, merchant) => `${kind === 'income' ? 'Entrada' : kind === 'transfer' ? 'Transferencia entre tus cuentas' : kind === 'refund' ? 'Devolución' : 'Gasto'} · ${kind === 'income' || kind === 'refund' ? '+' : '−'}${euros(amountCents)} · ${shortMerchant(merchant)} · por revisar`;

export default async function handler(req, res) {
  try {
    const requestUrl = new URL(req.url, 'https://misgastos.invalid');
    if ([...requestUrl.searchParams.keys()].some(key => /token|authorization|access.?key/i.test(key))) throw new ApiError(400, 'token_in_url', 'Envía el token solo en la cabecera Authorization.');
    if (process.env.VERCEL_ENV === 'production' && req.headers['x-forwarded-proto'] !== 'https') throw new ApiError(403, 'https_required', 'Usa HTTPS para enviar avisos.');
    if (req.method === 'POST' && Number(req.headers['content-length'] || 0) > 16384) throw new ApiError(413, 'body_too_large', 'El aviso supera 16 KB.');
    if (req.method === 'POST' && Buffer.byteLength(typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {})) > 16384) throw new ApiError(413, 'body_too_large', 'El aviso supera 16 KB.');
    const userId = await userFor(req);
    await supabase('rest/v1/rpc/cleanup_shortcut_text', { method: 'POST', body: '{}' });
    const path = new URL(req.url, 'https://misgastos.invalid').pathname;
    if (req.method === 'GET' && path.endsWith('/health')) return json(res, 200, { ok: true, service: 'misGastos' });
    if (req.method === 'POST' && path.endsWith('/shortcut')) {
      let body = req.body;
      if (typeof body === 'string') { try { body = JSON.parse(body); } catch { fail('El cuerpo debe ser JSON.'); } }
      const blank = v => v === undefined || v === null || String(v).trim() === '';
      const hasNotificationText = !blank(body?.titulo) || !blank(body?.subtitulo) || !blank(body?.texto);
      const notification = body?.origen === 'notificacion' || (blank(body?.importe) && hasNotificationText);
      if (blank(body?.importe) && !hasNotificationText && !notification) return json(res, 200, { ok: true, ignored: true, message: 'No ha llegado ningún pago: no se ha apuntado nada.', aviso: '' });
      if (notification || (typeof body?.app === 'string' && body.app.trim())) {
        const allowed = ['n26','bbva','trade republic','banco sabadell','sabadell','caixabank','santander','ing','revolut','openbank','wallet','cartera','bankinter','unicaja','abanca','kutxabank','ibercaja','imagin','evo','myinvestor','wise','cajamar','deutsche bank'];
        const app = String(body?.app ?? '').trim().toLowerCase();
        const configured = await supabase(`rest/v1/user_data?user_id=eq.${userId}&select=data`);
        const selected = configured?.[0]?.data?.profile?.shortcutBanks;
        if (!allowed.includes(app) || (Array.isArray(selected) && selected.length > 0 && !selected.some(name => String(name).toLowerCase() === app || (['wallet','cartera'].includes(app) && String(name).toLowerCase() === 'wallet/cartera') || (app === 'banco sabadell' && String(name).toLowerCase() === 'sabadell')))) return json(res, 200, { ok: true, ignored: true, message: 'App de banco no seleccionada: no se ha apuntado nada.', aviso: '' });
      }
      const parsed = notification ? parseNotification(body) : null;
      if (notification && !parsed) return json(res, 200, { ok: true, ignored: true, message: 'Notificación sin movimiento: no se ha apuntado nada.', aviso: '' });
      const value = notification ? { ...parsed, card: null, date: isoDate(body.fecha), rawText: [body.titulo,body.subtitulo,body.texto].filter(Boolean).join('. ').slice(0,4000), parser: `rules:${String(parsed.bank).toLowerCase().replace(/\s+/g,'_')}`, eventId: optional(body.idEvento, 128) ?? `auto-${createHash('sha256').update(`${body.app ?? ''}|${body.titulo ?? ''}|${body.subtitulo ?? ''}|${body.texto ?? ''}|${new Date().toISOString().slice(0, 16)}`).digest('hex').slice(0, 32)}` } : { ...input(body), kind: 'expense', direction: 'out', channel: 'apple_pay', parser: 'rules:wallet' };
      const existing = await supabase(`rest/v1/shortcut_events?event_id=eq.${encodeURIComponent(value.eventId)}&user_id=eq.${userId}&select=*`);
      if (existing.length) {
        const row = existing[0];
        if (row.amount_cents !== value.amountCents || row.merchant !== value.merchant) throw new ApiError(409, 'idempotency_conflict', 'Este idEvento ya se usó con otro pago. Usa un idEvento con segundos (por ejemplo la fecha con formato ISO 8601) o quítalo.');
        return json(res, 200, { ok: true, message: 'Este pago ya estaba registrado.', aviso: 'Ya estaba apuntado', transaction: transaction(row), duplicate: true });
      }
      // Compare recent alerts from either source for the same payment.
      if (value.kind === 'expense') {
        const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
        const other = await supabase(`rest/v1/shortcut_events?user_id=eq.${userId}&amount_cents=eq.${value.amountCents}&kind=eq.expense&created_at=gte.${encodeURIComponent(since)}&select=event_id,merchant,bank,origin,occurred_at`);
        const words = merchant => plain(String(merchant ?? '').replace(/\s+(?:check[ -]?in|wallet)$/i, '')).replace(/[^a-z0-9?]+/g, ' ').trim().split(/\s+/).filter(w => w && !/^(?:de|del|la|el|los|las|a|en|the|sl|sa|sarl|ltd|store|tienda|shop|\d+)$/.test(w));
        const sameMerchant = (a, b) => {
          const x = words(a), y = words(b);
          if (!x.length || !y.length) return false;
          const similar = (a, b) => a === b || (a.length === b.length && [...a].filter((c, i) => c !== b[i]).length === 1);
          const common = x.filter(w => y.some(v => similar(w, v))).length;
          return common / Math.min(x.length, y.length) >= .75 && (common >= 2 || x.length === 1 && y.length === 1 && x[0] === y[0]);
        };
        const bankKey = bank => plain(String(bank ?? '').replace(/\s+(?:visa|mastercard|tarjeta).*$/i, '')).replace(/[^a-z0-9]/g, '');
        const match = other.find(row => row.occurred_at?.slice(0, 10) === value.date && sameMerchant(row.merchant, value.merchant) && bankKey(row.bank) === bankKey(value.bank ?? value.card));
        if (match) {
          const readable = merchant => /[a-z??????]/.test(String(merchant ?? ''));
          if (notification && match.origin === 'notificacion' && !readable(match.merchant) && readable(value.merchant)) {
            await supabase(`rest/v1/shortcut_events?user_id=eq.${userId}&event_id=eq.${encodeURIComponent(match.event_id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ merchant: value.merchant }) });
          }
          return json(res, 200, { ok: true, duplicate: true, message: 'Este pago ya hab?a llegado por otra v?a.', aviso: 'Ya estaba apuntado' });
        }
      }
      const bank = value.bank ?? value.card ?? 'Apple Pay';
      const rows = await supabase('rest/v1/shortcut_events', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ event_id: value.eventId, user_id: userId, amount_cents: value.amountCents, merchant: value.merchant, bank, card: value.card, kind: value.kind, direction: value.direction, channel: value.channel, raw_text: value.rawText ?? null, parser: value.parser, origin: notification ? 'notificacion' : 'wallet', occurred_at: `${value.date}T12:00:00Z` }) });
      const notice = aviso(value.kind, value.amountCents, value.merchant);
      // iOS already shows the app name above every notification, so the title carries the payment itself.
      const push = await sendPush(userId, { title: notice.replace(/ · por revisar$/, ''), body: 'Por revisar · toca para confirmarlo', url: '/?ver=revisar', tag: value.eventId });
      return json(res, 201, { ok: true, message: `${value.kind === 'income' ? 'Ingreso' : 'Gasto'} de ${(value.amountCents / 100).toFixed(2).replace('.', ',')} € ${value.kind === 'income' ? 'de' : 'en'} ${value.merchant} registrado.`, aviso: notice, transaction: transaction(rows[0]), duplicate: false, push: push.sent });
    }
    throw new ApiError(404, 'not_found', 'Ruta no disponible.');
  } catch (error) {
    return sendError(res, error);
  }
}

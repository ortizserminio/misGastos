// POST /api/chat · AI chat over the user's own finances.
// The client sends its Supabase access token and the conversation (text only). The server loads the
// user's data, lets the model call read-only tools over it and returns the final answer.
import { json, ApiError, fail, supabase, sendError, userFor } from './_supabase.mjs';
import { complete, aiConfig } from './_ai.mjs';
import { tools, runTool, context, prepararMovimientos } from './_finance.mjs';

export const DAILY_LIMIT = 30;
const MAX_ROUNDS = 6;
export const SYSTEM = [
  'Eres el asistente de misGastos, una app personal de gastos en España. Respondes en español, con frases cortas y claras.',
  'Si la respuesta está en el resumen ya calculado del mes actual o del anterior, úsalo directamente sin llamar a herramientas.',
  'Para cualquier otra cifra (otros periodos, comercios, movimientos concretos, saldos) usa las herramientas: nunca inventes ni estimes importes.',
  'Si una herramienta no devuelve datos, dilo con naturalidad. Si la pregunta es ambigua sobre el periodo, usa el mes actual y dilo.',
  'Escribe los importes en euros con formato español (1.234,56 €). Usa como mucho una lista corta cuando ayude.',
  'Los movimientos "pendientes de revisar" aún no cuentan en los saldos de las cuentas.',
  'Puedes dar consejos generales de ahorro basados en sus datos, pero no recomiendes productos financieros concretos ni inversiones.',
  'Si te piden apuntar, anotar o registrar gastos, ingresos o transferencias (uno o varios), usa preparar_movimientos con todos a la vez. Deduce la categoría del concepto. No digas que ya están guardados: el usuario los confirma en la tarjeta. Si falta el importe o la cuenta es ambigua, pregúntalo.',
  'Si te preguntan algo que no tiene que ver con sus finanzas personales, dilo en una frase y vuelve al tema.',
].join('\n');

export const madridDate = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

export function conversation(body) {
  const list = body?.messages;
  if (!Array.isArray(list) || !list.length || list.length > 20) fail('La conversación no es válida.');
  const messages = list.map(m => {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string') fail('La conversación no es válida.');
    const content = m.content.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
    if (!content || content.length > 2000) fail('Cada mensaje debe tener entre 1 y 2000 caracteres.');
    return { role: m.role, content };
  });
  if (messages.at(-1).role !== 'user') fail('El último mensaje debe ser tuyo.');
  return messages;
}

// Atomic per-user daily counter in Postgres; returns the new count, or -1 if the limit was already reached.
async function bump(userId, day) {
  const count = await supabase('rest/v1/rpc/bump_chat_usage', { method: 'POST', body: JSON.stringify({ p_user: userId, p_day: day, p_limit: DAILY_LIMIT }) });
  if (typeof count !== 'number') throw new ApiError(500, 'database_error', 'No se ha podido comprobar el límite diario.');
  if (count < 0) throw new ApiError(429, 'daily_limit', `Has llegado al límite de ${DAILY_LIMIT} preguntas por hoy. Mañana podrás seguir.`);
  return count;
}

// A failed answer gives the question back. Only if the count is still ours: if another request bumped it
// meanwhile, nothing is returned (the user loses one question rather than going over the limit).
const refund = (userId, day, used) => supabase(`rest/v1/chat_usage?user_id=eq.${encodeURIComponent(userId)}&day=eq.${day}&count=eq.${used}`, { method: 'PATCH', body: JSON.stringify({ count: used - 1 }) });

// drafts: optional array that collects the movements the model prepared (see preparar_movimientos).
export async function answer(history, data, today, drafts = []) {
  const messages = [{ role: 'system', content: `${SYSTEM}\n\n${context(data, today)}` }, ...history];
  let model;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const result = await complete({ messages, tools, model });
    const message = result.message;
    model = result.model;
    const calls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
    if (!calls.length) return typeof message.content === 'string' && message.content.trim() ? message.content.trim() : 'No he sabido responder a eso. ¿Puedes preguntarlo de otra forma?';
    messages.push(message);
    for (const call of calls) {
      let out;
      if (call.function?.name === 'preparar_movimientos') {
        let args = {};
        try { const raw = call.function.arguments; args = typeof raw === 'string' && raw.trim() ? JSON.parse(raw) : (raw ?? {}); } catch { args = {}; }
        const prepared = prepararMovimientos(data, args, today);
        for (const draft of prepared.drafts) {
          if (drafts.length >= 10) break;
          if (!drafts.some(existing => JSON.stringify(existing) === JSON.stringify(draft))) drafts.push(draft);
        }
        out = prepared.result;
      } else out = runTool(call.function?.name, call.function?.arguments, data, today);
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(out) });
    }
  }
  return 'La pregunta necesita demasiados pasos. Prueba a hacerla más concreta.';
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); throw new ApiError(405, 'method_not_allowed', 'Usa POST.'); }
    const history = conversation(req.body);
    const userId = await userFor(req);
    const today = madridDate();
    aiConfig(); // without an AI key, fail before counting the question
    const used = await bump(userId, today);
    let reply;
    const drafts = [];
    try {
      const rows = await supabase(`rest/v1/user_data?user_id=eq.${encodeURIComponent(userId)}&select=data`);
      const data = rows?.[0]?.data ?? { transactions: [], assets: [], categories: [], accounts: [] };
      reply = await answer(history, data, today, drafts);
    } catch (error) { await refund(userId, today, used).catch(() => {}); throw error; }
    return json(res, 200, { reply, remaining: Math.max(DAILY_LIMIT - used, 0), ...(drafts.length ? { drafts } : {}) });
  } catch (error) { return sendError(res, error); }
}

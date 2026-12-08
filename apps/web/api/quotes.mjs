import {ApiError, json, sendError, userFor} from './_supabase.mjs';

const validSymbol = /^[A-Z0-9.:\-]{1,20}$/;
const quoteCache = new Map();
let rateCache = {value: null, until: 0};

async function external(url) {
  const response = await fetch(url);
  if (!response.ok) throw new ApiError(502, 'quotes_unavailable', 'No se han podido consultar los precios.');
  try { return await response.json(); }
  catch { throw new ApiError(502, 'quotes_unavailable', 'No se han podido consultar los precios.'); }
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); throw new ApiError(405, 'method_not_allowed', 'Usa GET.'); }
    await userFor(req);
    const key = process.env.FINNHUB_API_KEY;
    if (!key) throw new ApiError(503, 'quotes_unconfigured', 'Falta configurar los precios en directo.');
    const url = new URL(req.url, 'https://localhost');
    const search = url.searchParams.get('search');
    if (search !== null) {
      const q = search.trim();
      if (q.length < 1 || q.length > 40 || url.searchParams.has('symbols')) throw new ApiError(422, 'validation_error', 'Búsqueda no válida.');
      const data = await external(`https://finnhub.io/api/v1/search?q=${encodeURIComponent(q)}&token=${encodeURIComponent(key)}`);
      return json(res, 200, {results: (Array.isArray(data?.result) ? data.result : []).filter(x => validSymbol.test(x?.symbol) && typeof x?.description === 'string').slice(0, 10).map(x => ({symbol: x.symbol, name: x.description.slice(0, 80)}))});
    }
    const raw = url.searchParams.get('symbols');
    const symbols = raw?.split(',') ?? [];
    if (symbols.length < 1 || symbols.length > 20 || symbols.some(x => !validSymbol.test(x))) throw new ApiError(422, 'validation_error', 'Símbolos no válidos.');
    const quotes = {}, missing = [];
    await Promise.all([...new Set(symbols)].map(async symbol => {
      let item = quoteCache.get(symbol);
      if (!item || item.until <= Date.now()) {
        const data = await external(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(key)}`);
        item = {value: data, until: Date.now() + 20000};
        quoteCache.set(symbol, item);
      }
      const d = item.value;
      if (!Number.isFinite(d?.c) || d.c <= 0) { missing.push(symbol); return; }
      quotes[symbol] = {price:d.c, change:Number.isFinite(d.d)?d.d:0, changePct:Number.isFinite(d.dp)?d.dp:0, prevClose:Number.isFinite(d.pc)?d.pc:null, time:Number.isFinite(d.t)?d.t:null};
    }));
    if (rateCache.until <= Date.now()) {
      try { const data = await external('https://api.frankfurter.app/latest?from=USD&to=EUR'); rateCache = {value:Number.isFinite(data?.rates?.EUR)?data.rates.EUR:null, until:Date.now()+3600000}; }
      catch { rateCache = {value:null, until:Date.now()+60000}; }
    }
    return json(res, 200, {quotes, currency:'USD', eurRate:rateCache.value, missing});
  } catch (e) {
    if (!(e instanceof ApiError)) return sendError(res, new ApiError(502, 'quotes_unavailable', 'No se han podido consultar los precios.'));
    return sendError(res, e);
  }
}

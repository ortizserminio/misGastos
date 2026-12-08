import {ApiError, json, sendError, userFor} from './_supabase.mjs';

const validSymbol = /^[A-Z0-9.:\-^=]{1,24}$/;
const usefulTypes = new Set(['EQUITY', 'ETF', 'MUTUALFUND', 'INDEX', 'CRYPTOCURRENCY']);
const quoteCache = new Map();
const historyCache = new Map();
let rateCache = {value: null, until: 0};

async function external(url) {
  const response = await fetch(url, {headers: {'User-Agent': 'Mozilla/5.0 (compatible; misGastos/1.0)', Accept: 'application/json'}, signal: AbortSignal.timeout(8000)});
  if (!response.ok) throw new ApiError(502, 'quotes_unavailable', 'No se han podido consultar los precios.');
  try { return await response.json(); }
  catch { throw new ApiError(502, 'quotes_unavailable', 'No se han podido consultar los precios.'); }
}

async function ratesFor(quotes) {
  if (!Object.values(quotes).some(q => q.currency && q.currency !== 'EUR')) return null;
  if (rateCache.until <= Date.now()) {
    try { const data = await external('https://api.frankfurter.app/latest?from=EUR'); rateCache = {value: data?.rates ?? null, until: Date.now() + 3600000}; }
    catch { rateCache = {value: null, until: Date.now() + 60000}; }
  }
  return rateCache.value;
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); throw new ApiError(405, 'method_not_allowed', 'Usa GET.'); }
    await userFor(req);
    const url = new URL(req.url, 'https://localhost');
    const search = url.searchParams.get('search');
    const history = url.searchParams.get('history');
    if (history !== null) {
      const symbol = history.toUpperCase(), date = url.searchParams.get('date');
      if (!validSymbol.test(symbol) || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date || date < '1990-01-01' || date > new Date().toISOString().slice(0, 10)) throw new ApiError(422, 'validation_error', 'Símbolo o fecha no válidos.');
      const key = `${symbol}:${date}`, cached = historyCache.get(key);
      if (cached?.until > Date.now()) return json(res, 200, cached.value);
      const start = Math.floor(Date.parse(date + 'T00:00:00Z') / 1000), end = start + 86400;
      const data = await external(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${start - 7 * 86400}&period2=${end}&interval=1d`);
      const chart = data?.chart?.result?.[0], closes = chart?.indicators?.quote?.[0]?.close ?? [];
      let index = -1;
      for (let i = 0; i < (chart?.timestamp?.length ?? 0); i++) if (chart.timestamp[i] < end && Number.isFinite(closes[i]) && closes[i] > 0) index = i;
      if (index < 0) throw new ApiError(404, 'price_not_found', 'No hay precio de ese valor para esa fecha.');
      const close = closes[index], currency = chart.meta?.currency || '', usedDate = new Date(chart.timestamp[index] * 1000).toISOString().slice(0, 10);
      const normalized = ['GBp', 'GBX'].includes(currency) ? 'GBP' : currency;
      const amount = normalized === 'GBP' && currency !== 'GBP' ? close / 100 : close;
      const rates = normalized === 'EUR' ? null : (await external(`https://api.frankfurter.app/${usedDate}?from=EUR`))?.rates;
      const closeEur = normalized === 'EUR' ? amount : Number.isFinite(rates?.[normalized]) && rates[normalized] > 0 ? amount / rates[normalized] : null;
      if (closeEur === null) throw new ApiError(404, 'price_not_found', 'No hay precio de ese valor para esa fecha.');
      const value = {symbol, date: usedDate, close, currency, closeEur};
      historyCache.set(key, {value, until: Date.now() + 12 * 3600000});
      return json(res, 200, value);
    }
    if (search !== null) {
      const q = search.trim();
      if (q.length < 1 || q.length > 40 || url.searchParams.has('symbols')) throw new ApiError(422, 'validation_error', 'Búsqueda no válida.');
      const data = await external(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=10&newsCount=0&listsCount=0`);
      return json(res, 200, {results: (Array.isArray(data?.quotes) ? data.quotes : []).filter(x => usefulTypes.has(x?.quoteType) && typeof x?.symbol === 'string' && validSymbol.test(x.symbol.toUpperCase())).slice(0, 10).map(x => ({symbol: x.symbol.toUpperCase(), name: x.longname || x.shortname || '', exchange: x.exchDisp || '', type: x.quoteType}))});
    }
    const symbols = url.searchParams.get('symbols')?.split(',').map(x => x.toUpperCase()) ?? [];
    if (symbols.length < 1 || symbols.length > 20 || symbols.some(x => !validSymbol.test(x))) throw new ApiError(422, 'validation_error', 'Símbolos no válidos.');
    const quotes = {}, missing = [];
    await Promise.all([...new Set(symbols)].map(async symbol => {
      try {
        let item = quoteCache.get(symbol);
        if (!item || item.until <= Date.now()) {
          const data = await external(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1d`);
          const meta = data?.chart?.result?.[0]?.meta;
          if (!Number.isFinite(meta?.regularMarketPrice) || meta.regularMarketPrice <= 0) throw Error('Missing price');
          item = {value: meta, until: Date.now() + 20000};
          quoteCache.set(symbol, item);
        }
        const d = item.value, prevClose = Number.isFinite(d.chartPreviousClose) ? d.chartPreviousClose : Number.isFinite(d.previousClose) ? d.previousClose : null;
        const change = prevClose === null ? null : d.regularMarketPrice - prevClose;
        quotes[symbol] = {price: d.regularMarketPrice, currency: d.currency || '', priceEur: null, change, changePct: prevClose ? change / prevClose * 100 : null, prevClose, time: Number.isFinite(d.regularMarketTime) ? d.regularMarketTime : null};
      } catch { missing.push(symbol); }
    }));
    const rates = await ratesFor(quotes);
    for (const q of Object.values(quotes)) {
      const currency = ['GBp', 'GBX'].includes(q.currency) ? 'GBP' : q.currency;
      const amount = currency === 'GBP' && q.currency !== 'GBP' ? q.price / 100 : q.price;
      q.priceEur = currency === 'EUR' ? amount : Number.isFinite(rates?.[currency]) && rates[currency] > 0 ? amount / rates[currency] : null;
    }
    return json(res, 200, {quotes, missing});
  } catch (e) {
    if (!(e instanceof ApiError)) return sendError(res, new ApiError(502, 'quotes_unavailable', 'No se han podido consultar los precios.'));
    return sendError(res, e);
  }
}

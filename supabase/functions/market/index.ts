// Market data for members. Keys stay here, answers are cached so the free limits last.
// FINNHUB_KEY: US stocks. ALPHAVANTAGE_KEY (optional): daily prices for London funds.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const ORIGINS = ['https://aldogordoni.github.io', 'http://localhost:4200'];
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const FINNHUB = Deno.env.get('FINNHUB_KEY') ?? '';
const ALPHA = Deno.env.get('ALPHAVANTAGE_KEY') ?? '';
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
type Json = Record<string, any>;

const cors = (req: Request) => {
  const origin = req.headers.get('origin') ?? '';
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
};

// Fresh from the cache, else from the source, else the old answer
async function cached(key: string, age: number, load: () => Promise<Json | null>): Promise<Json | null> {
  const { data: row } = await admin.from('market_cache').select('data,fetched_at').eq('key', key).maybeSingle();
  if (row && Date.now() - Date.parse(row.fetched_at) < age) return row.data;
  try {
    const data = await load();
    if (data) {
      await admin.from('market_cache').upsert({ key, data, fetched_at: new Date().toISOString() });
      return data;
    }
  } catch (e) {
    console.error(key, String(e).replace(/(token|apikey)=[^&\s"]+/g, '$1=hidden'));
  }
  return row?.data ?? null;
}
async function finnhub(path: string, query: Json = {}): Promise<any> {
  if (!FINNHUB) throw new Error('No Finnhub key');
  const url = new URL('https://finnhub.io/api/v1/' + path);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, String(v));
  const r = await fetch(url, { headers: { 'X-Finnhub-Token': FINNHUB }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(path + ' ' + r.status);
  return r.json();
}
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

const pounds = () => cached('fx:USD', 6 * HOUR, async () => {
  const r = await fetch('https://api.frankfurter.dev/v1/latest?base=USD&symbols=GBP', { signal: AbortSignal.timeout(8000) });
  const j = await r.json();
  return num(j?.rates?.GBP) ? { rate: j.rates.GBP } : null;
});
const quote = (s: string) => cached('quote:' + s, 5 * MIN, async () => {
  const q = await finnhub('quote', { symbol: s });
  return q?.c > 0 ? { price: q.c, change: num(q.dp), at: q.t * 1000 } : null;
});
const figures = (s: string) => cached('figures:' + s, DAY, async () => {
  const m = (await finnhub('stock/metric', { symbol: s, metric: 'all' }))?.metric;
  return m ? { vol: num(m['3MonthADReturnStd']), beta: num(m.beta), high: num(m['52WeekHigh']), low: num(m['52WeekLow']), pe: num(m.peTTM), dividend: num(m.currentDividendYieldTTM) } : null;
});
const results = (s: string) => cached('results:' + s, 12 * HOUR, async () => {
  const list = (await finnhub('calendar/earnings', { symbol: s, from: day(Date.now()), to: day(Date.now() + 120 * DAY) }))?.earningsCalendar;
  if (!Array.isArray(list)) return null;
  const next = list.filter((e: Json) => e.date).sort((a: Json, b: Json) => (a.date < b.date ? -1 : 1))[0];
  return { next: next ? { day: next.date, hour: next.hour ?? '', eps: num(next.epsEstimate) } : null };
});
const ratings = (s: string) => cached('ratings:' + s, DAY, async () => {
  const list = await finnhub('stock/recommendation', { symbol: s });
  return Array.isArray(list) ? { list: list.slice(0, 4).map((r: Json) => ({ period: r.period, strongBuy: r.strongBuy, buy: r.buy, hold: r.hold, sell: r.sell, strongSell: r.strongSell })) } : null;
});
const history = (s: string) => cached('history:' + s, DAY, async () => {
  const list = await finnhub('stock/earnings', { symbol: s });
  return Array.isArray(list) ? { list: list.slice(0, 4).map((r: Json) => ({ period: r.period, actual: num(r.actual), estimate: num(r.estimate) })) } : null;
});
const stories = (s: string) => cached('news:' + s, 30 * MIN, async () => {
  const list = await finnhub('company-news', { symbol: s, from: day(Date.now() - 7 * DAY), to: day(Date.now()) });
  return Array.isArray(list) ? { list: list.filter((n: Json) => /^https:\/\//.test(n.url)).slice(0, 8).map((n: Json) => ({ title: String(n.headline).slice(0, 200), source: String(n.source).slice(0, 40), url: n.url, at: n.datetime * 1000 })) } : null;
});
// London funds: 100 daily closes give the price and how much it moves
const london = (s: string) => cached('london:' + s, 20 * HOUR, async () => {
  if (!ALPHA) return null;
  const r = await fetch(`https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${encodeURIComponent(s)}.LON&apikey=${ALPHA}`, { signal: AbortSignal.timeout(10000) });
  const days = (await r.json())?.['Time Series (Daily)'];
  if (!days) return null;
  const close = Object.keys(days).sort().map((d) => +days[d]['4. close']).filter((v) => v > 0);
  if (close.length < 20) return null;
  const moves = close.slice(1).map((v, i) => Math.log(v / close[i]));
  const mean = moves.reduce((a, b) => a + b, 0) / moves.length;
  const vol = Math.sqrt(moves.reduce((a, b) => a + (b - mean) ** 2, 0) / (moves.length - 1)) * Math.sqrt(252) * 100;
  return { close: close.at(-1), before: close.at(-2), at: Date.parse(Object.keys(days).sort().at(-1)!), vol };
});

async function each<T, R>(list: T[], many: number, work: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(many, list.length) }, async () => {
    while (next < list.length) { const i = next++; out[i] = await work(list[i]); }
  }));
  return out;
}

Deno.serve(async (req) => {
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST' });
  try {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: who } = await admin.auth.getUser(token);
    if (!who?.user) return reply(401, { error: 'Sign in first.' });
    const { data: member } = await admin.from('members').select('user_id').eq('user_id', who.user.id).maybeSingle();
    if (!member) return reply(403, { error: 'This account is not approved.' });

    const body = await req.json().catch(() => ({}));
    const ok = (s: unknown): s is string => typeof s === 'string' && /^[A-Z0-9][A-Z0-9.\-]{0,11}$/.test(s);
    const fx = (await pounds())?.rate ?? null;

    if (body.action === 'overview') {
      const list = (Array.isArray(body.holdings) ? body.holdings : []).filter((h: Json) => ok(h?.symbol)).slice(0, 40) as { symbol: string; market: string }[];
      const rows = await each(list, 5, async (h) => {
        if (h.market === 'LSE') {
          const d = await london(h.symbol);
          // London quotes these funds in pounds or in pence: the page checks it against the last known price
          return { symbol: h.symbol, price: d?.close ?? null, currency: 'GBP', change: d ? (d.close / d.before - 1) * 100 : null, at: d?.at ?? null, vol: d?.vol ?? null };
        }
        const [q, m, r] = [await quote(h.symbol), await figures(h.symbol), await results(h.symbol)];
        return { symbol: h.symbol, price: q?.price ?? null, currency: 'USD', change: q?.change ?? null, at: q?.at ?? null, vol: m?.vol ?? null, beta: m?.beta ?? null, high: m?.high ?? null, low: m?.low ?? null, next: r?.next ?? null };
      });
      return reply(200, { live: !!FINNHUB, london: !!ALPHA, fx, rows });
    }
    if (body.action === 'detail' && ok(body.symbol)) {
      const [r, h, n] = await Promise.all([ratings(body.symbol), history(body.symbol), stories(body.symbol)]);
      return reply(200, { live: !!FINNHUB, ratings: r?.list ?? [], history: h?.list ?? [], news: n?.list ?? [] });
    }
    if (body.action === 'search' && typeof body.text === 'string' && FINNHUB) {
      const text = body.text.trim().slice(0, 40);
      const found = text ? await cached('search:' + text.toLowerCase(), 7 * DAY, () => finnhub('search', { q: text, exchange: 'US' })) : null;
      return reply(200, { list: (found?.result ?? []).filter((x: Json) => ok(x.symbol)).slice(0, 8).map((x: Json) => ({ symbol: x.symbol, name: String(x.description).slice(0, 80) })) });
    }
    return reply(200, { list: [] });
  } catch (e) {
    console.error(e);
    return reply(500, { error: 'Market data is not available right now.' });
  }
});

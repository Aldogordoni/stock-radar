// The news feed. A timer in the database calls it every 15 minutes, and members can ask for a refresh.
// It reads public feeds, sorts the stories and stores headline, source and link. Never the article itself.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { about, empty, kindOf, parseFeed, Raw, shortName, tidy, toneOf, topicsOf } from './rules.ts';

const ORIGINS = ['https://aldogordoni.github.io', 'http://localhost:4200'];
const MIN = 60_000, DAY = 24 * 60 * MIN;
const KEEP_DAYS = 45, FRESH = 10 * MIN;
const FINNHUB = Deno.env.get('FINNHUB_KEY') ?? '';
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const cors = (req: Request) => {
  const origin = req.headers.get('origin') ?? '';
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
};

interface Source { id: string; feed: string; url: string; symbol?: string; only?: RegExp }
const GENERAL: Source[] = [
  { id: 'nasdaq-markets', feed: 'Nasdaq', url: 'https://www.nasdaq.com/feed/rssoutbound?category=Markets' },
  { id: 'nasdaq-technology', feed: 'Nasdaq', url: 'https://www.nasdaq.com/feed/rssoutbound?category=Technology' },
  { id: 'sa-general', feed: 'Seeking Alpha', url: 'https://seekingalpha.com/market_currents.xml' },
  { id: 'fed', feed: 'Federal Reserve', url: 'https://www.federalreserve.gov/feeds/press_monetary.xml' },
  { id: 'boe', feed: 'Bank of England', url: 'https://www.bankofengland.co.uk/rss/news', only: /bank rate|monetary policy (summary|report|committee)|interest rate/i },
];
const ofSymbol = (s: string): Source[] => [
  { id: 'nasdaq:' + s, feed: 'Nasdaq', url: 'https://www.nasdaq.com/feed/rssoutbound?symbol=' + encodeURIComponent(s), symbol: s },
  { id: 'sa:' + s, feed: 'Seeking Alpha', url: `https://seekingalpha.com/api/sa/combined/${encodeURIComponent(s)}.xml`, symbol: s },
  ...(FINNHUB ? [{ id: 'finnhub:' + s, feed: 'Finnhub', url: '', symbol: s }] : []),
];

async function read(src: Source): Promise<Raw[]> {
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  if (src.feed === 'Finnhub') {
    const r = await fetch(`https://finnhub.io/api/v1/company-news?symbol=${encodeURIComponent(src.symbol!)}&from=${day(Date.now() - 5 * DAY)}&to=${day(Date.now())}`, { headers: { 'X-Finnhub-Token': FINNHUB }, signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error(String(r.status));
    const list = await r.json();
    return (Array.isArray(list) ? list : []).slice(0, 30).filter((n) => n?.headline && /^https:\/\//.test(n.url) && n.datetime > 0)
      .map((n) => ({ title: String(n.headline).slice(0, 240), url: n.url, source: String(n.source || 'Finnhub').slice(0, 60), at: n.datetime * 1000, tickers: [src.symbol!], names: {}, key: n.url }));
  }
  const r = await fetch(src.url, { headers: { 'User-Agent': 'StockRadar/1.0 (personal news reader)', Accept: 'application/rss+xml, application/xml, text/xml' }, signal: AbortSignal.timeout(12_000) });
  if (!r.ok) throw new Error(String(r.status));
  return parseFeed(await r.text(), src.feed).filter((x) => !src.only || src.only.test(x.title));
}
const hash = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');

interface Row { id: string; title: string; url: string; source: string; published_at: string; symbols: string[]; names: Record<string, string>; topics: string[]; kind: string; tone: string; general: boolean }

/** Reads the feeds that are due and stores what is new. Answers how many stories were added */
async function collect(symbols: string[], known: Record<string, string>): Promise<{ added: number; failed: string[] }> {
  const all = [...GENERAL, ...symbols.flatMap(ofSymbol)];
  const { data: seen } = await admin.from('market_cache').select('key,fetched_at').like('key', 'feed:%');
  const last = new Map((seen ?? []).map((r) => [r.key, Date.parse(r.fetched_at)]));
  const due = all.filter((s) => Date.now() - (last.get('feed:' + s.id) ?? 0) > FRESH);
  const rows = new Map<string, Row>(), failed: string[] = [], done: string[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(5, due.length) }, async () => {
    while (next < due.length) {
      const src = due[next++];
      try {
        for (const x of await read(src)) {
          if (Date.now() - x.at > (src.symbol ? 14 : 30) * DAY || empty(x.title)) continue;
          const id = await hash(x.key), old = rows.get(id);
          const names = { ...x.names };
          for (const t of [...x.tickers, src.symbol ?? '']) if (known[t]) names[t] = known[t];
          const kind = kindOf(x.title, x.source, x.url);
          const symbols = [...new Set([...(old?.symbols ?? []), ...about(x.title, [...new Set(x.tickers)], names)])].slice(0, 12);
          rows.set(id, {
            id, title: tidy(x.title), url: x.url, source: x.source, published_at: new Date(x.at).toISOString(), symbols,
            names: Object.fromEntries(Object.entries({ ...old?.names, ...names }).filter(([t]) => symbols.includes(t))),
            topics: topicsOf(x.title), kind, tone: toneOf(x.title, kind),
            // Shown to everybody: general feeds, and round-ups that are about no share in particular
            general: !src.symbol || !!old?.general || !symbols.length,
          });
        }
        done.push(src.id);
      } catch (e) { failed.push(src.id); console.error(src.id, String(e).slice(0, 120)); }
    }
  }));

  // A story can come from several feeds at different times: keep every share that it was filed under
  const list = [...rows.values()], fresh: Row[] = [];
  let added = 0;
  for (let i = 0; i < list.length; i += 100) {
    const part = list.slice(i, i + 100);
    const { data, error } = await admin.from('news').select('id,symbols,names,general').in('id', part.map((r) => r.id));
    if (error) throw error;
    const old = new Map((data ?? []).map((r) => [r.id, r]));
    for (const r of part) {
      const o = old.get(r.id);
      if (!o) { fresh.push(r); added++; continue; }
      const symbols = [...new Set([...o.symbols, ...r.symbols])].slice(0, 12), general = o.general || r.general;
      if (symbols.length !== o.symbols.length || general !== o.general) fresh.push({ ...r, symbols, names: { ...o.names, ...r.names }, general });
    }
  }
  for (let i = 0; i < fresh.length; i += 200) {
    const { error } = await admin.from('news').upsert(fresh.slice(i, i + 200));
    if (error) throw error;
  }
  if (done.length) await admin.from('market_cache').upsert(done.map((id) => ({ key: 'feed:' + id, data: {}, fetched_at: new Date().toISOString() })));
  return { added, failed };
}

/** Shares with a feed of their own. Funds have none: the general feeds cover them */
async function followed(user?: string): Promise<{ symbols: string[]; names: Record<string, string> }> {
  let h = admin.from('holdings').select('symbol,name').eq('kind', 'stock'), w = admin.from('watchlist').select('symbol,name');
  if (user) { h = h.eq('user_id', user); w = w.eq('user_id', user); }
  const [a, b] = await Promise.all([h, w]);
  const names: Record<string, string> = {};
  for (const r of [...(a.data ?? []), ...(b.data ?? [])]) names[r.symbol] = shortName(r.name || '') || names[r.symbol] || '';
  return { symbols: Object.keys(names).slice(0, 120), names };
}

Deno.serve(async (req) => {
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST' });
  try {
    const job = req.headers.get('x-job');
    if (job) {
      const { data } = await admin.from('market_cache').select('data').eq('key', 'job').maybeSingle();
      if (!data?.data?.code || job !== data.data.code) return reply(401, { error: 'Not allowed' });
      const { symbols, names } = await followed();
      const result = await collect(symbols, names);
      await admin.from('news').delete().lt('published_at', new Date(Date.now() - KEEP_DAYS * DAY).toISOString());
      return reply(200, result);
    }
    const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: who } = await admin.auth.getUser(bearer);
    if (!who?.user) return reply(401, { error: 'Sign in first.' });
    const { data: member } = await admin.from('members').select('user_id').eq('user_id', who.user.id).maybeSingle();
    if (!member) return reply(403, { error: 'This account is not approved.' });
    const { symbols, names } = await followed(who.user.id);
    return reply(200, await collect(symbols, names));
  } catch (e) {
    console.error(e);
    return reply(500, { error: 'News is not available right now.' });
  }
});

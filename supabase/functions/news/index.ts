// The news feed. A timer in the database calls it every 10 minutes, and members can ask for a refresh.
// GET answers the general news for the phone widget: the latest analysis and the best covered events, nothing personal.
// It reads public feeds, sorts the stories and stores headline, source and link. Never the article itself.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { eventsOf } from './events.ts';
import { addDevice, keys, notify, test } from './notify.ts';
import { about, companiesIn, empty, kindOf, minor, parseFeed, Raw, shortName, tidy, toneOf, topicsOf } from './rules.ts';

const ORIGINS = ['https://aldogordoni.github.io', 'http://localhost:4200'];
const MIN = 60_000, DAY = 24 * 60 * MIN;
const KEEP_DAYS = 45, FRESH = 8 * MIN;
const FINNHUB = Deno.env.get('FINNHUB_KEY') ?? '';
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const cors = (req: Request) => {
  const origin = req.headers.get('origin') ?? '';
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    Vary: 'Origin',
  };
};

interface Source { id: string; feed: string; url: string; symbol?: string; only?: RegExp; every?: number }
const several = (feed: string, name: string, address: (x: string) => string, list: string[]): Source[] => list.map((x) => ({ id: name + '-' + x, feed, url: address(x) }));
const GENERAL: Source[] = [
  // Top, world, business, economy, finance, earnings, technology, investing, energy, politics, health, Europe, Asia, cybersecurity
  ...several('CNBC', 'cnbc', (x) => `https://www.cnbc.com/id/${x}/device/rss/rss.html`, ['100003114', '100727362', '10001147', '20910258', '10000664', '15839135', '19854910', '15839069', '19836768', '10000113', '10000108', '19794221', '19832390', '100807029']),
  { id: 'mw-top', feed: 'MarketWatch', url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories' },
  { id: 'mw-bulletins', feed: 'MarketWatch', url: 'https://feeds.marketwatch.com/marketwatch/bulletins' },
  ...several('WSJ', 'wsj', (x) => `https://feeds.content.dowjones.io/public/rss/${x}`, ['RSSMarketsMain', 'RSSWorldNews', 'WSJcomUSBusiness', 'RSSWSJD']),
  // All, stock market, economy, indicators, currencies, commodities, crypto
  ...several('Investing.com', 'investing', (x) => `https://www.investing.com/rss/${x}.rss`, ['news', 'news_25', 'news_14', 'news_95', 'news_1', 'news_11', 'news_301']),
  { id: 'aljazeera', feed: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml' },
  ...several('Sky News', 'sky', (x) => `https://feeds.skynews.com/feeds/rss/${x}.xml`, ['world', 'business', 'technology']),
  { id: 'techcrunch', feed: 'TechCrunch', url: 'https://techcrunch.com/feed/' },
  ...several('TechCrunch', 'techcrunch', (x) => `https://techcrunch.com/category/${x}/feed/`, ['artificial-intelligence', 'security', 'hardware', 'venture']),
  { id: '9to5mac', feed: '9to5Mac', url: 'https://9to5mac.com/feed/', every: 30 * MIN },
  // Large files, so once an hour
  { id: 'fortune', feed: 'Fortune', url: 'https://fortune.com/feed/fortune-feeds/?id=3230629', every: 60 * MIN },
  { id: 'toms', feed: 'Tom’s Hardware', url: 'https://www.tomshardware.com/feeds.xml', every: 60 * MIN },
  { id: 'nasdaq-markets', feed: 'Nasdaq', url: 'https://www.nasdaq.com/feed/rssoutbound?category=Markets' },
  { id: 'nasdaq-technology', feed: 'Nasdaq', url: 'https://www.nasdaq.com/feed/rssoutbound?category=Technology' },
  { id: 'sa-general', feed: 'Seeking Alpha', url: 'https://seekingalpha.com/market_currents.xml' },
  { id: 'fed', feed: 'Federal Reserve', url: 'https://www.federalreserve.gov/feeds/press_monetary.xml' },
  { id: 'boe', feed: 'Bank of England', url: 'https://www.bankofengland.co.uk/rss/news', only: /bank rate|monetary policy (summary|report|committee)|interest rate/i },
];
/** Large and much discussed shares of every sector, technology first. Each gets its own feeds, whoever follows it */
const UNIVERSE = ('NVDA AAPL MSFT GOOGL AMZN META TSLA AVGO TSM ANT ORCL AMD ARM INTC QCOM MU MRVL ASML AMAT LRCX KLAC SNDK DELL SMCI ANET CRWV NBIS PLTR CRM NOW SNOW ADBE SHOP CRWD PANW NET ZS NFLX SPOT UBER RDDT '
  + 'IONQ RGTI QBTS SPCX RKLB ASTS COIN HOOD MSTR SOFI PYPL V JPM GS BAC BLK OKLO SMR VST CEG GEV CCJ MP XOM CVX BP SHEL LMT RTX BA GE LLY NVO MRNA PFE UNH ISRG WMT COST KO PEP MCD SBUX NKE DIS BABA SONY AZN HSBC F GM').split(' ');
const SLOW = 40 * MIN;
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
      .map((n) => ({ title: String(n.headline).slice(0, 240), url: n.url, source: String(n.source || 'Finnhub').slice(0, 60), at: n.datetime * 1000, tickers: [src.symbol!], names: {}, key: n.url, summary: String(n.summary ?? '').slice(0, 400) }));
  }
  const r = await fetch(src.url, { headers: { 'User-Agent': 'StockRadar/1.0 (personal news reader)', Accept: 'application/rss+xml, application/xml, text/xml' }, signal: AbortSignal.timeout(12_000) });
  if (!r.ok) throw new Error(String(r.status));
  return parseFeed(await r.text(), src.feed).filter((x) => !src.only || src.only.test(x.title));
}
const hash = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');

interface Row { id: string; summary: string; title: string; url: string; source: string; published_at: string; symbols: string[]; names: Record<string, string>; topics: string[]; kind: string; tone: string; general: boolean }

/** Reads the feeds that are due and stores what is new. Answers how many stories were added */
async function collect(symbols: string[], known: Record<string, string>, wide = false): Promise<{ added: number; failed: string[] }> {
  const all = [...GENERAL, ...symbols.flatMap(ofSymbol), ...(wide ? UNIVERSE.filter((s) => !symbols.includes(s)).flatMap(ofSymbol).map((x) => ({ ...x, every: SLOW })) : [])];
  const { data: seen } = await admin.from('market_cache').select('key,fetched_at').like('key', 'feed:%');
  const last = new Map((seen ?? []).map((r) => [r.key, Date.parse(r.fetched_at)]));
  const due = all.filter((s) => Date.now() - (last.get('feed:' + s.id) ?? 0) > (s.every ?? FRESH) - MIN)
    // A run has little time: the feeds that matter most first, then the ones that waited longest
    .sort((a, b) => Number(!!a.every) - Number(!!b.every) || (last.get('feed:' + a.id) ?? 0) - (last.get('feed:' + b.id) ?? 0)).slice(0, 120);
  const rows = new Map<string, Row>(), failed: string[] = [], done: string[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(8, due.length) }, async () => {
    while (next < due.length) {
      const src = due[next++];
      try {
        for (const x of await read(src)) {
          if (Date.now() - x.at > (src.symbol ? 14 : /fed|boe/.test(src.id) ? 30 : 4) * DAY || empty(x.title) || (!src.symbol && minor(x.title))) continue;
          const id = await hash(x.key), old = rows.get(id);
          if (!x.tickers.length) Object.assign(x, companiesIn(x.title));
          const names = { ...x.names };
          for (const t of [...x.tickers, src.symbol ?? '']) if (known[t]) names[t] = known[t];
          const kind = kindOf(x.title, x.source, x.url);
          const symbols = [...new Set([...(old?.symbols ?? []), ...about(x.title, [...new Set(x.tickers)], names)])].slice(0, 12);
          rows.set(id, {
            id, summary: x.summary, title: tidy(x.title), url: x.url, source: x.source, published_at: new Date(x.at).toISOString(), symbols,
            names: Object.fromEntries(Object.entries({ ...old?.names, ...names }).filter(([t]) => symbols.includes(t))),
            topics: topicsOf(x.title), kind, tone: toneOf(x.title, kind),
            // Shown to everybody: general feeds, and round-ups that are about no share in particular
            general: !src.symbol || UNIVERSE.includes(src.symbol) || !!old?.general || !symbols.length,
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
  if (req.method === 'GET' && new URL(req.url).searchParams.has('key')) {
    try { return reply(200, { key: (await keys(admin)).pub }); } catch (e) { console.error(e); return reply(500, { error: 'Notifications are not available right now.' }); }
  }
  if (req.method === 'GET') {
    try {
      const [{ data: news, error }, { data: written }] = await Promise.all([
        admin.from('news').select('id,title,url,source,published_at,symbols,topics,kind,tone').eq('general', true).neq('kind', 'Opinion').order('published_at', { ascending: false }).limit(700),
        admin.from('analyses').select('at,body').order('at', { ascending: false }).limit(1),
      ]);
      if (error) throw error;
      const list = (news ?? []).filter((n) => !minor(n.title));
      const line = (n: { title: string; url: string; source: string; published_at: string; tone: string; kind: string; topics: string[]; symbols: string[] }) => ({ title: n.title, url: n.url, source: n.source, at: n.published_at, tone: n.tone, kind: n.kind, topic: n.topics[0] ?? '', symbols: n.symbols.slice(0, 3) });
      const top = eventsOf(list).slice(0, 14).map((e) => ({ ...line(e.lead), at: e.last, stories: e.stories.length, sources: e.sources.length, tone: e.up > e.down ? 'Positive' : e.down > e.up ? 'Negative' : 'Neutral' }));
      return new Response(JSON.stringify({ at: new Date().toISOString(), analysis: written?.[0] ?? null, top, latest: list.slice(0, 120).map(line) }), { headers: { ...cors(req), 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=240' } });
    } catch (e) { console.error(e); return reply(500, { error: 'News is not available right now.' }); }
  }
  if (req.method !== 'POST') return reply(405, { error: 'Use POST' });
  try {
    const job = req.headers.get('x-job');
    if (job) {
      const { data } = await admin.from('market_cache').select('data').eq('key', 'job').maybeSingle();
      if (!data?.data?.code || job !== data.data.code) return reply(401, { error: 'Not allowed' });
      const { symbols, names } = await followed();
      const result = await collect(symbols, names, true);
      await admin.from('news').delete().lt('published_at', new Date(Date.now() - KEEP_DAYS * DAY).toISOString());
      // Notifications never stop the feed
      let sent = 0;
      try { sent = await notify(admin, followed); } catch (e) { console.error('notify', e); }
      return reply(200, { ...result, sent });
    }
    const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: who } = await admin.auth.getUser(bearer);
    if (!who?.user) return reply(401, { error: 'Sign in first.' });
    const { data: member } = await admin.from('members').select('user_id').eq('user_id', who.user.id).maybeSingle();
    if (!member) return reply(403, { error: 'This account is not approved.' });
    const body = await req.json().catch(() => ({}));
    if (body?.action === 'device') {
      const wrong = await addDevice(admin, who.user.id, body.sub);
      return wrong ? reply(400, { error: wrong }) : reply(200, { ok: true });
    }
    if (body?.action === 'forget') {
      await admin.from('push_devices').delete().eq('user_id', who.user.id).eq('endpoint', String(body.endpoint ?? ''));
      return reply(200, { ok: true });
    }
    if (body?.action === 'test') return reply(200, { sent: await test(admin, who.user.id) });
    const { symbols, names } = await followed(who.user.id);
    return reply(200, await collect(symbols, names));
  } catch (e) {
    console.error(e);
    return reply(500, { error: 'News is not available right now.' });
  }
});

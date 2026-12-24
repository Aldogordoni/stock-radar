// Reading a feed and sorting its stories. No network and no database here, so the tests can run it.
export type StoryKind = 'News' | 'Results' | 'Rumour' | 'Opinion' | 'Official';
export type Tone = 'Positive' | 'Neutral' | 'Negative';
export interface Raw { title: string; url: string; source: string; at: number; tickers: string[]; names: Record<string, string>; key: string }

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', eacute: 'é' };
/** Plain text of a feed field: no CDATA, no tags, entities decoded once or twice, as some feeds escape them twice */
export function text(s: string): string {
  let out = s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  for (let i = 0; i < 2; i++) {
    out = out.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, e: string) => {
      if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? all;
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 31 && n < 0x10ffff ? String.fromCodePoint(n) : ' ';
    });
  }
  return out.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}
const field = (item: string, tag: string) => text(new RegExp(`<${tag}(?: [^>]*)?>([\\s\\S]*?)</${tag}>`).exec(item)?.[1] ?? '');
const ticker = (s: string) => (/^[A-Z][A-Z0-9.\-]{0,9}$/.test(s) ? s : '');
/** "NVIDIA Corporation" is "NVIDIA" to a reader */
export const shortName = (s: string) => s.replace(/,? (Inc|Corp|Corporation|Incorporated|Company|Co|Ltd|Limited|plc|N\.?V|S\.?A|AG|SE|Holdings?|Group|Class [A-C])\b\.?/gi, '').replace(/^The /, '').replace(/[ ,&]+$/, '').trim();

export function parseFeed(xml: string, feed: string): Raw[] {
  const out: Raw[] = [];
  for (const item of xml.split(/<item(?: [^>]*)?>/).slice(1)) {
    const title = field(item, 'title').slice(0, 240), guid = field(item, 'guid'), at = Date.parse(field(item, 'pubDate').replace(/ Z$/, ' GMT'));
    let url = field(item, 'link').replace(/[?#].*$/, ''), key = url;
    const names: Record<string, string> = {}, tickers = new Set<string>();
    if (feed === 'Seeking Alpha') {
      // Short news has only its number in the feed of one share, and a full address in the general feed
      const id = /MarketCurrent:(\d+)/.exec(guid)?.[1] ?? /\/news\/(\d+)/.exec(url)?.[1];
      if (id) { key = 'sa-' + id; if (!/\/news\/\d/.test(url)) url = 'https://seekingalpha.com/news/' + id; }
      for (const m of item.matchAll(/<sa:symbol>(.*?)<\/sa:symbol>\s*<sa:company_name>([\s\S]*?)<\/sa:company_name>/g)) {
        const t = ticker(m[1]);
        if (t) { tickers.add(t); names[t] = shortName(text(m[2])).slice(0, 60); }
      }
      for (const m of item.matchAll(/<category domain="[^"]*\/symbol\/([^"]+)"/g)) { const t = ticker(m[1].toUpperCase()); if (t) tickers.add(t); }
    } else {
      for (const t of field(item, 'nasdaq:tickers').split(',')) if (ticker(t.trim())) tickers.add(t.trim());
    }
    if (!title || !/^https:\/\//.test(url) || !Number.isFinite(at)) continue;
    const source = feed === 'Nasdaq' ? field(item, 'dc:creator').slice(0, 60) || 'Nasdaq' : feed;
    out.push({ title, url, source, at: Math.min(at, Date.now()), tickers: [...tickers], names, key });
  }
  return out;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Is this share in the headline, by its name or its ticker? */
export function named(title: string, symbol: string, name = ''): boolean {
  if (symbol.length > 1 && new RegExp(`(^|[^A-Za-z])${escape(symbol)}([^A-Za-z]|$)`).test(title)) return true;
  const first = shortName(name).split(/[\s,.]+/)[0] ?? '';
  // A first word that is an everyday word says nothing alone: "Advanced", "General", "American"
  const word = first.length > 3 && !/^(advanced|american|general|first|national|united|global|international|bank|vanguard|ishares|applied|micro|delta|energy|target|block|match|snap|unity|visa)$/i.test(first) ? first : shortName(name);
  return word.length > 2 && new RegExp(`(^|[^A-Za-z])${escape(word)}([^A-Za-z]|$)`, 'i').test(title);
}
/** A round-up lists dozens of shares. It is about the ones that its headline names */
export function about(title: string, tickers: string[], names: Record<string, string>): string[] {
  const hit = tickers.filter((t) => named(title, t, names[t]));
  return tickers.length <= 4 ? tickers : hit.length ? hit : tickers.length <= 8 ? tickers : [];
}

const COMMENT = /motley fool|zacks|marketbeat|validea|24\/7 wall|bnk invest|investorplace|kiplinger|insider monkey|schaeffer|valuewalk|dividend channel|stock options channel|preferred stock channel|etf channel/i;
const PLAIN = /^stock market today|^(why|here's why) .*(today|this week|this morning|on (mon|tues|wednes|thurs|fri)day)\b|\b(q[1-4]|quarter)\b.*\b(earnings|results|revenue|beat|miss|lag|top|surpass)/i;
const VIEW = /\?$|\b(better buy|best buy|(stocks?|etfs?|shares) to (buy|own|watch|avoid|hold)|should (you|investors)|is it (time|too late)|if you('d| had)? invested|could (be worth|make you|soar|double|turn)|millionaire|no-brainer|prediction|my (top|favorite)|buy the dip|screaming buy|reasons? to (buy|sell|own)|worth buying|price target)\b/i;
const HEARSAY = /\b(reportedly|rumou?r(s|ed)?|sources?( say|:)|said to|in (advanced |early )?talks|talks to|consider(s|ing)|weighs|weighing|mulls?|mulling|explor(es|ing)|eyes|nears|on reports?|reports? (tied|say|that|of)|may (buy|sell|acquire|ban|spin))\b|(:|-|–) (report|sources?|wsj|bloomberg|ft|reuters)$/i;
const NUMBERS = /\b(q[1-4]|(first|second|third|fourth|fiscal|holiday)[- ]quarter|quarterly|earnings|results|eps|non-gaap|guidance|sales forecast|revenue)\b/i;
export function kindOf(title: string, source: string, url: string): StoryKind {
  if (/federalreserve\.gov|bankofengland\.co\.uk/.test(url)) return 'Official';
  if (/seekingalpha\.com\/article\//.test(url) || (COMMENT.test(source) && !PLAIN.test(title)) || VIEW.test(title)) return 'Opinion';
  return HEARSAY.test(title) ? 'Rumour' : NUMBERS.test(title) ? 'Results' : 'News';
}

const GOOD = /\b(rise[sn]?|rose|rising|jump(s|ed|ing)?|soar(s|ed|ing)?|surg(e|es|ed|ing)|climb(s|ed|ing)?|gain(s|ed|ing)?|rall(y|ies|ied)|rebound(s|ed)?|advances|higher|in the green|supported|beat(s)?|top(s|ped) (estimates|forecasts|expectations|views)|surpass(es|ed)?|record (high|profit|revenue|sales|quarter)|upgrade[sd]?|outperform(s|ed)?|rais(es|ed) (its |full-year |fy ?\d* )?(guidance|outlook|forecast|dividend|target|stake)|w[io]n(s)?|approv(al|es|ed)|strong(er)?|boost(s|ed)?|buybacks?|breakthrough|expand(s|ed)?|partner(s|ship)|bullish|optimism|eas(es|ed|ing) (fears|worries|tensions))\b/gi;
const BAD = /\b(fall(s|en|ing)?|fell|retreat(s|ed|ing)?|loses?|div(es?|ed)|dip(s|ped)?|pressured|scrutiny|drop(s|ped|ping)?|slid(e|es|ing)?|sink(s|ing)?|sank|plung(e|es|ed|ing)|tumbl(e|es|ed|ing)|slump(s|ed)?|declin(e|es|ed|ing)|lower(ed|s)?|miss(es|ed)?|lag(s|ged)?|cuts?|downgrade[sd]?|underperform(s|ed)?|lawsuits?|sue[sd]?|prob(e|es)|investigat(ion|es|ed)|recall(s|ed)?|warn(s|ed|ing)?|weak(er|ness)?|loss(es)?|layoffs?|delay(s|ed)?|bans?|curbs?|risks?|fraud|bankruptcy|sell-?off|under pressure|smuggling|halt(s|ed)?|fears?|bearish|slow(s|down|ing)|breach|fine[sd]|short seller)\b/gi;
/** Daily guesses on how far-away markets will open, and lists of what to watch, say nothing */
export const empty = (title: string) => /\b(stock market|bourse)\b.*\b(may|tipped|predicted|expected|poised|called|likely)\b|\bopen (predicted|expected|likely)\b|^stocks to watch|notable .* option activity|\betf (in|out)flows\b/i.test(title);
const count = (s: string, r: RegExp) => (s.match(r) ?? []).length;
/** From the wording alone. The first part of a headline says what happened, the rest says why */
export function toneOf(title: string, kind: StoryKind): Tone {
  if (kind === 'Official' || /\?$/.test(title)) return 'Neutral';
  const plain = title.replace(/\b(loss|losses) (narrow|shrink)\w*/gi, 'gains').replace(/\b(cuts?|lowers?|lowering|lower) (costs?|debt|bond yields?|rates?|inflation)\b/gi, '')
    .replace(/\b(revers|trim|par|recoup|eras|narrow)\w* .{0,24}\bloss(es)?\b/gi, 'gains').replace(/\bbeaten[- ]down\b|\bstop[- ]loss\b|\brisk[- ]free\b/gi, '');
  const main = plain.split(/\s(?:as|after|amid|despite|while|when|even|but|following|on)\s|[;:]\s/i);
  for (const part of [/^stock market today/i.test(title) ? main.slice(1).join(' ') : main[0], plain]) {
    const score = count(part, GOOD) - count(part, BAD);
    if (score) return score > 0 ? 'Positive' : 'Negative';
  }
  return 'Neutral';
}

const TOPICS: [string, RegExp][] = [
  ['Rates and economy', /\b(fed|fomc|federal reserve|interest rates?|rate (cut|hike|decision)|inflation|cpi|jobs report|payrolls|unemployment|bank of england|treasur(y|ies)|bond yields?|tariffs?|gdp|recession|consumer confidence)\b/i],
  ['AI and chips', /\b(ai|artificial intelligence|chips?|chipmakers?|semiconductors?|gpus?|data cent(er|re)s?|memory|openai|anthropic)\b/i],
  ['Quantum computing', /\bquantum\b/i],
  ['Takeovers', /\b(takeover|acqui(re|res|red|sition)|merger|buyout|to buy (a |an |the |its |out |rival|part|stake)|bid for|go(es|ing)? private|stake in|spin-?off)\b/i],
  ['Energy', /\b(nuclear|uranium|oil|crude|natural gas|lng|solar|utilities|power deal|opec)\b/i],
  ['Metals', /\b(rare earths?|lithium|copper|gold|silver|miner(s|als)?|mining)\b/i],
  ['Crypto', /\b(bitcoin|crypto(currency)?|ethereum|stablecoins?|blockchain)\b/i],
  ['Space', /\b(spacex|rockets?|satellites?|space|orbit|nasa)\b/i],
  ['Health', /\b(fda|drug(s|maker)?|trial|obesity|vaccines?|biotech|pharma)\b/i],
];
/** Daily columns start with their own name and the date, which the feed shows already */
export const tidy = (title: string) => title.replace(/^stock market today,? [a-z]+\.? \d+: /i, '');
export const topicsOf = (title: string) => TOPICS.filter(([, r]) => r.test(title)).map(([name]) => name);

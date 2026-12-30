// Which events are worth a notification, and what the daily summary says. Pure rules, tested on real stories.
import { eventsOf, type NewsEvent, type Told, wordsOf } from './events.ts';
import { companiesIn } from './rules.ts';

export interface Item extends Told { summary?: string; names?: Record<string, string>; general?: boolean }
export interface Alarm { level: 2 | 3; title: string; body: string; symbol: string | null; stories: string[]; links: { source: string; url: string }[] }
export interface Sent { title: string; stories: string[]; titles?: string[] }

const HOUR = 3_600_000;
/** Things that change what a company is worth */
const COMPANY = /\b(bankrupt\w*|chapter 11|halt(s|ed)? (trading|sales|production)|trading halt|delist\w*|fraud|indict\w*|charge[sd] (over|with)|raid(s|ed)?|sec (probe|charges|sues)|investigat\w*|prob(e|es)|antitrust|recall\w*|breach\w*|hack\w*|cyber ?attacks?|steps? down|resign\w*|oust\w*|(new|names?|appoints?) .{0,30}(ceo|cfo|chief executive)|acquir\w*|acquisition|takeover|buyout|merger|(agrees|plans|offers|in talks|on track) to (buy|sell|acquire|merge)|stock split|share sale|(cuts?|slashes|lowers|raises|lifts|boosts) .{0,20}(guidance|forecast|outlook)|profit warning|beats? .{0,30}(estimates|expectations|forecasts)|miss(es)? .{0,30}(estimates|expectations|forecasts)|(quarterly|q[1-4]) (results|earnings|profit|revenue)|lay ?offs?|job cuts|bans?|banned|export (curbs?|controls?)|lawsuit|sues|sued|settle(s|ment)|fda (approv\w*|rejects)|plung\w*|soars?|surg(es?|ed)|tumbl\w*|crash\w*|slump\w*|jumps?|joins? (the )?s&p|set to join|unlock|(wins|lands) .{0,30}(deal|order))\b|\b(stock|shares?)\b.{0,40}\b([5-9]|[1-9]\d)(\.\d+)?%|\b(up|down|jumps?|falls?|drops?|sinks?|gains?|loses?) (about |over |nearly )?([5-9]|[1-9]\d)(\.\d+)?%/i;
/** Things that move every market */
const WORLD = /\b(fed(eral reserve)?|fomc|bank of england|boe|ecb|boj) .{0,20}(cuts?|raises?|hikes?|holds?|keeps?|leaves?|surprises?)\b|\b(rate (cut|hike|decision)|war|invasion|invades?|(air ?)?strikes? (on|against)|attacks?|missiles?|ceasefire|peace deal|sanctions|tariffs?|defaults?|shutdown|state of emergency|circuit breaker|recession|inflation (jumps|falls|cools|rises|slows|hits)|jobs report|payrolls|embargo|blockade|assassinat\w*|coup|export (bill|curbs?|controls?|law)|chip (bill|curbs?|law))\b/i;
/** Shocks. Two outlets are enough */
const SHOCK = /\b((military|precision|air|missile|drone) ?(strikes?|attacks?)|declares? war|invasion|invades?|coup|assassinat\w*|(fed|bank of england|ecb) .{0,20}(cuts?|raises?|hikes?) (interest )?rates?|circuit breaker|markets? crash\w*|state of emergency|goes bankrupt|files for bankruptcy|chapter 11)\b/i;
/** Round-ups and comment repeat what is known */
const TALK = /\?$|^(why|how|what|here['’]s|\d+ (things|stocks|reasons|charts))\b|\b(live updates?|live:|follow live|stock market (today|news)|stocks? to (watch|buy)|premarket|movers|wall street (ends|closes|opens|might)|stocks? (finish|fall|slip|rise|close|end|retreat|pressured|settle)|futures|roundup|recap|review|hands-on|market talk|investing club|our (next|investment|favou?rite)|shrugs?|best deals?|benchmarks?|sponsored)\b|^(the )?wall street\b|\bplus,|\blive q&a|\bask us\b/i;
/** What outlets put in place of a description */
const FILLER = /investing club holds|some of the best analysis|follow live|subscribe|read more|^live\b|more…/i;
const TECH = new Set(['AI and chips', 'Quantum computing', 'Space', 'Software and security']);

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
/** Whole sentences up to a length, so that nothing stops in the middle */
export function brief(text: string, max: number): string {
  let out = '';
  if (FILLER.test(text)) return '';
  for (const s of clean(text).split(/(?<=[^A-Z][.!?])\s+(?=[A-Z“"‘])/)) { if ((out + ' ' + s).trim().length > max || !/[.!?”"’]$/.test(s)) break; out = (out + ' ' + s).trim(); }
  return out;
}
const known = (a: Sent, stories: string[], title: string) => {
  if (a.stories.some((s) => stories.includes(s))) return true;
  const x = new Set([a.title, ...(a.titles ?? [])].flatMap(wordsOf)), y = wordsOf(title), same = y.filter((w) => x.has(w)).length;
  return (same >= 2 && same / y.length >= 0.5) || (same >= 3 && same / y.length >= 0.38);
};
/** A followed share that a headline names, or that is the only one it was filed under */
const mineIn = (e: NewsEvent<Item>, followed: Map<string, string>) => {
  for (const n of e.stories) {
    const said = companiesIn(n.title).tickers;
    for (const s of n.symbols) if (followed.has(s) && said.length <= 3 && (said.includes(s) || (n.symbols.length === 1 && !said.length))) return s;
  }
  return null;
};
const outlets = (list: string[]) => (list.length === 1 ? list[0] : `${list[0]} and ${list.length - 1} other${list.length > 2 ? 's' : ''}`);

/** Fresh events that this person should hear of now. `sent` holds what went out before */
export function important(items: Item[], followed: Map<string, string>, sent: Sent[], since: number, now = Date.now()): Alarm[] {
  const out: Alarm[] = [], headline = new Map(items.map((n) => [n.id, n.title]));
  // Everything that was told about an event counts as known, also under another headline
  const old: Sent[] = sent.map((a) => ({ ...a, titles: a.stories.map((id) => headline.get(id) ?? '') }));
  for (const e of eventsOf(items, now, 14)) {
    const last = Date.parse(e.last), n = e.sources.length;
    if (now - last > 1.5 * HOUR || last < since) continue;
    const told = e.stories.filter((s) => !TALK.test(s.title));
    if (!told.length) continue;
    const lead = told.includes(e.lead) ? e.lead : told[0], text = told.map((s) => s.title).join(' | ');
    const mine = mineIn(e, followed), big = COMPANY.test(text), world = WORLD.test(text), large = companiesIn(text).tickers.length > 0, tech = large && e.topics.some((t) => TECH.has(t));
    let level = 0;
    if (lead.kind === 'Official' || (n >= 4 && (big || world || tech || mine)) || (n >= 3 && (big || world)) || (n >= 2 && SHOCK.test(text)) || (mine && big && n >= 2)) level = 3;
    else if ((mine && (big || lead.kind === 'Rumour' || lead.kind === 'Results' || n >= 2)) || (n >= 3 && (tech || e.topics.length > 0)) || (n >= 2 && ((big && (tech || large)) || (world && e.topics.length > 0)))) level = 2;
    const stories = e.stories.map((s) => s.id);
    if (!level || old.some((a) => known(a, stories, lead.title)) || out.some((a) => known(a, stories, lead.title))) continue;
    const from = [lead.source, ...e.sources.filter((s) => s !== lead.source)];
    const why = [lead.kind === 'Rumour' ? 'Rumour, not confirmed.' : '', mine ? `You follow ${followed.get(mine) || mine}.` : ''].filter(Boolean).join(' ');
    out.push({
      level: level as 2 | 3, title: lead.title, symbol: mine, stories,
      body: clean([why, brief(told.find((s) => s === lead && s.summary)?.summary || told.find((s) => s.summary)?.summary || '', 170), `Reported by ${outlets(from)}.`].filter(Boolean).join(' ')),
      links: from.slice(0, 5).map((s) => ({ source: s, url: (told.find((x) => x.source === s) ?? e.stories.find((x) => x.source === s))!.url })),
    });
  }
  return out.sort((a, b) => b.level - a.level);
}

/** The last 24 hours in a few lines: the biggest events, this person's shares, and what is due today */
export function summary(items: Item[], followed: Map<string, string>, headline: string, due: string[], now = Date.now()): Alarm {
  const events = eventsOf(items, now, 24).filter((e) => e.stories.some((s) => !TALK.test(s.title)) && !/\bEPS\b/.test(e.lead.title));
  const plain = (e: NewsEvent<Item>) => (TALK.test(e.lead.title) ? e.stories.find((s) => !TALK.test(s.title))! : e.lead);
  const wide = events.filter((e) => e.sources.length > 1).slice(0, 4), taken = new Set(wide.map((e) => e.id));
  const mine = events.filter((e) => !taken.has(e.id) && mineIn(e, followed) && (e.lead.kind !== 'News' || COMPANY.test(e.stories.map((n) => n.title).join(' | ')))).slice(0, 3), all = [...wide, ...mine];
  const lines = [...wide.map((e) => plain(e).title), ...mine.map((e) => plain(e).title)];
  const body = [due.length ? `Today: ${due.join(', ')}.` : '', ...lines.map((l) => '• ' + l)].filter(Boolean).join('\n');
  return { level: 2, title: headline || (lines.length ? 'Your daily summary' : 'A quiet day'), body: body || 'No big story in the last 24 hours.', symbol: null, stories: all.flatMap((e) => e.stories.map((s) => s.id)).slice(0, 60), links: all.map((e) => ({ source: plain(e).source, url: plain(e).url })) };
}

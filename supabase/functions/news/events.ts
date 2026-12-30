// Many outlets write about the same event. This puts their stories together, by the rare words that headlines share.
export interface Told { id: string; title: string; url: string; source: string; published_at: string; symbols: string[]; topics: string[]; kind: string; tone: string }
export interface NewsEvent<T extends Told = Told> { id: string; lead: T; stories: T[]; sources: string[]; symbols: string[]; topics: string[]; first: string; last: string; up: number; down: number; score: number }

const STOP = new Set(('a an and are as at be been by for from has have he her his how in into is it its more new not of on or our over s says said say she t than that the their them they this to up was we were what when where which who why will with you your after amid about against all also back before big but can could down first get gets here just last like make may most much next no now off one out set still take top two us u.s uk vs year years day days week today 2026 2027 report reports stock stocks share shares market markets news live update updates here’s it’s per cent million billion via between during under while would should gaap eps revenue non-gaap adj declares dividend reverse split announces names raises reports quarter fiscal shares etf fund beats misses little changed higher lower inc corp ltd group co').split(' '));
const TECH = new Set(['AI and chips', 'Quantum computing', 'Space', 'Software and security']);
const stem = (w: string) => (w.length > 5 ? w.replace(/(ings?|ed|es|s|ly)$/, '') : w.length > 3 ? w.replace(/s$/, '') : w);
export const wordsOf = (title: string) => [...new Set(title.toLowerCase().replace(/[’']s\b/g, '').replace(/u\.s\./g, 'us').split(/[^a-z0-9&$%.-]+/).map((w) => w.replace(/^[.\-$]+|[.\-%]+$/g, '')).filter((w) => w.length > 1 && !STOP.has(w) && !/^\d{1,2}$/.test(w)).map(stem))];

/** Groups stories, best covered first. Weight comes from separate outlets: ten stories of one outlet are one voice */
export function eventsOf<T extends Told>(items: T[], now = Date.now(), hours = 48): NewsEvent<T>[] {
  const list = items.filter((n) => n.kind !== 'Opinion' && now - Date.parse(n.published_at) < hours * 3_600_000).sort((a, b) => (a.published_at < b.published_at ? -1 : 1));
  const words = list.map((n) => wordsOf(n.title)), seen = new Map<string, number>();
  for (const w of words) for (const x of w) seen.set(x, (seen.get(x) ?? 0) + 1);
  const weight = (w: string) => Math.log(1 + list.length / (seen.get(w) ?? 1));
  const groups: { at: number; bag: Map<string, number>; norm: number; of: number[] }[] = [], having = new Map<string, Set<number>>();
  list.forEach((n, i) => {
    const mine = words[i], norm = Math.sqrt(mine.reduce((s, w) => s + weight(w) ** 2, 0)) || 1, near = new Map<number, { dot: number; same: number }>();
    for (const w of mine) for (const g of having.get(w) ?? []) {
      const x = near.get(g) ?? { dot: 0, same: 0 };
      x.dot += weight(w) ** 2 * (groups[g].bag.get(w)! / groups[g].of.length);
      x.same++;
      near.set(g, x);
    }
    let best = -1, top = 0;
    for (const [g, x] of near) {
      const like = x.dot / (norm * groups[g].norm);
      if (x.same > 1 && like > top && Date.parse(n.published_at) - groups[g].at < 30 * 3_600_000) { top = like; best = g; }
    }
    if (best < 0 || top < 0.3) { best = groups.push({ at: 0, bag: new Map(), norm: 1, of: [] }) - 1; }
    const g = groups[best];
    g.of.push(i);
    g.at = Date.parse(n.published_at);
    for (const w of mine) {
      g.bag.set(w, (g.bag.get(w) ?? 0) + 1);
      if (!having.has(w)) having.set(w, new Set());
      having.get(w)!.add(best);
    }
    g.norm = Math.sqrt([...g.bag].reduce((s, [w, c]) => s + (weight(w) * (c / g.of.length)) ** 2, 0)) || 1;
  });
  return groups.map((g) => {
    const stories = g.of.map((i) => list[i]).reverse(), sources = [...new Set(stories.map((n) => n.source))];
    const often = <K extends 'symbols' | 'topics'>(k: K) => { const c = new Map<string, number>(); for (const n of stories) for (const x of n[k]) c.set(x, (c.get(x) ?? 0) + 1); return [...c].filter(([, v]) => v >= stories.length / 3).sort((a, b) => b[1] - a[1]).map(([x]) => x); };
    // The headline that shares most with the others speaks for all
    const typical = (n: T) => wordsOf(n.title).reduce((s, w) => s + ((g.bag.get(w) ?? 1) - 1) * weight(w), 0) / Math.sqrt(wordsOf(n.title).length || 1) - (n.title.length > 110 ? 2 : 0);
    const lead = stories.reduce((a, b) => (typical(b) > typical(a) ? b : a)), age = (now - Date.parse(stories[0].published_at)) / 3_600_000;
    return {
      id: list[g.of[0]].id, lead, stories, sources, symbols: often('symbols').slice(0, 5), topics: often('topics').slice(0, 2), first: stories.at(-1)!.published_at, last: stories[0].published_at,
      up: stories.filter((n) => n.tone === 'Positive').length, down: stories.filter((n) => n.tone === 'Negative').length,
      // Technology first, then the freshest and the widest covered
      score: (sources.length * 2 + Math.min(6, stories.length) * 0.5) * Math.exp(-age / 20) * (stories.some((n) => n.topics.some((t) => TECH.has(t))) ? 1.4 : 1),
    };
  }).sort((a, b) => b.score - a.score);
}

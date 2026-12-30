import { NewsItem } from './models';

const FUNDS = /^(GOOG|FOX|SPY|QQQ|QQQM|DIA|IWM|VOO|VTI|IVV|VUG|VGT|SOXX|SMH|SOX|XL[A-Z]{1,2}|USO|UCO|UNG|DBO|USL|FCG|XOP|GLD|SLV|EWY|DBA|MOO|SOYB|WEAT|CORN|AIQ|DXYZ|SP500|SPX|COMP|INDU|DJIA?|NDX|RUT|VIX|US\d+[YM])$/;
export interface Talked { symbol: string; name: string; count: number; latest: NewsItem }

/** Shares that keep coming up in the news of the last three days, without the ones already followed */
export function talkedAbout(items: NewsItem[], followed: Set<string>, now = Date.now()): Talked[] {
  const by = new Map<string, Talked>();
  for (const n of items) {
    if (n.kind === 'Opinion' || now - Date.parse(n.published_at) > 3 * 86_400_000) continue;
    for (const s of n.symbols) {
      if (followed.has(s) || FUNDS.test(s) || s.length > 5) continue; // longer ones are private companies
      const t = by.get(s) ?? { symbol: s, name: '', count: 0, latest: n };
      t.count++;
      t.name ||= n.names?.[s] ?? '';
      if (n.published_at > t.latest.published_at) t.latest = n;
      by.set(s, t);
    }
  }
  return [...by.values()].filter((t) => t.count > 1).sort((a, b) => b.count - a.count || (a.latest.published_at < b.latest.published_at ? 1 : -1)).slice(0, 10);
}

import { Kind, Market } from './models';

export interface Imported {
  symbol: string;
  name: string;
  kind: Kind;
  market: Market;
  quantity: number;
  cost_gbp: number;
  last_price_gbp: number;
}

/** One line of a CSV, with quotes */
export function splitLine(line: string): string[] {
  const out: string[] = [];
  let cell = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { out.push(cell); cell = ''; }
    else cell += c;
  }
  out.push(cell);
  return out;
}

const FUND = /\b(etf|ucits|vanguard|ishares|invesco|spdr|index|tracker|all-world|s&p 500)\b/i;

/**
 * Trading 212's history export: every buy adds shares and cost, every sell takes the average cost out.
 * What is left is what the person holds. Rows in another order than time are sorted first.
 */
export function readTrading212(csv: string): { holdings: Imported[]; problem: string } {
  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  const head = splitLine(lines[0] ?? '').map((h) => h.trim().toLowerCase());
  const at = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const col = {
    action: at('action'), time: at('time'), isin: at('isin'), ticker: at('ticker'), name: at('name'),
    shares: at('no. of shares', 'quantity'), total: at('total', 'total (gbp)'), currency: at('currency (total)'),
  };
  if (col.action < 0 || col.ticker < 0 || col.shares < 0 || col.total < 0) {
    return { holdings: [], problem: 'This isn’t a Trading 212 history export. In the app, open History, tap the export icon, include orders, and pick a range that covers your first buy.' };
  }
  const rows = lines.slice(1).map(splitLine).sort((a, b) => (a[col.time] < b[col.time] ? -1 : 1));
  const open = new Map<string, Imported>();
  let foreign = false;
  for (const r of rows) {
    const action = (r[col.action] ?? '').toLowerCase();
    const buy = action.includes('buy'), sell = action.includes('sell');
    const symbol = (r[col.ticker] ?? '').trim().toUpperCase();
    const n = Number(r[col.shares]), total = Math.abs(Number(r[col.total]));
    if ((!buy && !sell) || !symbol || !(n > 0) || !Number.isFinite(total)) continue;
    if (col.currency >= 0 && r[col.currency] && r[col.currency] !== 'GBP') foreign = true;
    const name = (r[col.name] ?? '').trim(), isin = (r[col.isin] ?? '').slice(0, 2).toUpperCase();
    const fund = FUND.test(name);
    const h = open.get(symbol) ?? { symbol, name, kind: fund ? 'fund' : 'stock', market: isin === 'US' ? 'US' : fund || isin === 'GB' || isin === 'IE' ? 'LSE' : 'EU', quantity: 0, cost_gbp: 0, last_price_gbp: 0 };
    if (buy) { h.quantity += n; h.cost_gbp += total; }
    else {
      const part = h.quantity > 0 ? Math.min(1, n / h.quantity) : 1;
      h.cost_gbp *= 1 - part;
      h.quantity = Math.max(0, h.quantity - n);
    }
    h.last_price_gbp = total / n;
    open.set(symbol, h);
  }
  const holdings = [...open.values()].filter((h) => h.quantity > 1e-6)
    .map((h) => ({ ...h, quantity: +h.quantity.toFixed(8), cost_gbp: +h.cost_gbp.toFixed(2), last_price_gbp: +h.last_price_gbp.toFixed(6) }));
  return {
    holdings,
    problem: foreign ? 'Some totals are not in pounds, so check the cost of each holding.' : holdings.length ? '' : 'No open holdings in this file. Pick a range that covers your first buy.',
  };
}

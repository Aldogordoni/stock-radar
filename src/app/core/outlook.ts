import { Holding } from './models';

/**
 * Rough yearly swings and market sensitivity, used only until measured figures arrive.
 * They are round estimates, and the pages say so wherever they are used.
 */
const ESTIMATES: Record<string, [vol: number, beta: number]> = {
  VUAG: [0.16, 1], VUSA: [0.16, 1], VWRP: [0.15, 0.95], VWRL: [0.15, 0.95], VEUA: [0.15, 0.85], EQQQ: [0.2, 1.2], ISF: [0.13, 0.7],
  AAPL: [0.28, 1.1], ABNB: [0.4, 1.3], AMD: [0.55, 1.8], AMZN: [0.32, 1.3], ANT: [0.65, 1.6], ARM: [0.6, 1.9], ASML: [0.4, 1.4], AVGO: [0.48, 1.5],
  BA: [0.36, 1.2], COIN: [0.8, 2.4], COST: [0.22, 0.8], CRM: [0.36, 1.2], DIS: [0.28, 1], GOOGL: [0.3, 1.1], INTC: [0.55, 1.4], IONQ: [0.95, 2.4],
  JNJ: [0.18, 0.4], JPM: [0.24, 1], KO: [0.17, 0.4], LLY: [0.34, 0.6], MCD: [0.19, 0.5], META: [0.36, 1.3], MSFT: [0.24, 1], MU: [0.6, 1.8],
  NFLX: [0.36, 1.1], NKE: [0.36, 1.1], NVDA: [0.45, 1.7], ORCL: [0.48, 1.4], PEP: [0.18, 0.4], PLTR: [0.65, 1.9], PYPL: [0.4, 1.4], QBTS: [1.05, 2.4],
  RGTI: [1.1, 2.4], RKLB: [0.85, 2.1], SBUX: [0.32, 0.9], SHOP: [0.55, 1.8], SOFI: [0.65, 1.9], TSLA: [0.6, 1.9], UBER: [0.38, 1.3], V: [0.2, 0.8], WMT: [0.21, 0.6],
};
export const estimateOf = (h: Pick<Holding, 'symbol' | 'kind'>): [vol: number, beta: number] =>
  ESTIMATES[h.symbol] ?? (h.kind === 'fund' ? [0.16, 1] : [0.4, 1.2]);

/** The broad funds here, and which other holdings sit inside them already */
const US_GIANTS = ['NVDA', 'AAPL', 'META', 'AMD', 'ORCL', 'NFLX', 'KO', 'MCD', 'MSFT', 'AMZN', 'GOOGL', 'GOOG', 'TSLA', 'AVGO', 'JPM', 'LLY', 'V', 'WMT', 'COST', 'JNJ', 'PEP', 'DIS', 'CRM', 'NKE', 'SBUX', 'BA', 'INTC', 'MU', 'UBER', 'PLTR', 'ABNB', 'PYPL'];
export const INSIDE: Record<string, string[]> = {
  VUAG: US_GIANTS, VUSA: US_GIANTS, VWRP: [...US_GIANTS, 'ASML'], VWRL: [...US_GIANTS, 'ASML'], VEUA: ['ASML'],
};

export interface Range {
  low: number;
  high: number;
}
/** Where a value is likely to be after some days, if it swings as it has lately. No guess on direction. */
export function rangeOf(value: number, vol: number, days: number, spread = 1): Range {
  const s = vol * Math.sqrt(days / 365) * spread;
  return { low: value * Math.exp(-s), high: value * Math.exp(s) };
}
/** The usual move over some days, as a share */
export const usualMove = (vol: number, days: number) => Math.exp(vol * Math.sqrt(days / 365)) - 1;

/** How closely two holdings move together. Round figures: funds nearly as one, single stocks about half */
export function togetherness(a: Holding, b: Holding): number {
  if (a.symbol === b.symbol) return 1;
  if (a.kind === 'fund' && b.kind === 'fund') return 0.88;
  if (a.kind === 'fund' || b.kind === 'fund') return 0.6;
  return 0.45;
}
export function portfolioVol(parts: { holding: Holding; weight: number; vol: number }[]): number {
  let sum = 0;
  for (const a of parts) for (const b of parts) sum += a.weight * b.weight * a.vol * b.vol * togetherness(a.holding, b.holding);
  return Math.sqrt(sum);
}

/** The rise needed to get back to what was paid */
export const riseToBreakEven = (value: number, cost: number) => (value > 0 && cost > value ? cost / value - 1 : 0);

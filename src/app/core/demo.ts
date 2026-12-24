import { Holding, Scan } from './models';

/** An invented portfolio for visitors. Nobody's real holdings */
const row = (symbol: string, name: string, kind: Holding['kind'], market: Holding['market'], quantity: number, cost_gbp: number, last_price_gbp: number): Holding => ({
  id: 'demo-' + symbol, symbol, name, kind, market, quantity, cost_gbp, last_price_gbp, last_price_at: '2026-12-23T21:00:00Z', note: '',
});
export const DEMO_HOLDINGS: Holding[] = [
  row('VUAG', 'Vanguard S&P 500', 'fund', 'LSE', 40, 4010, 111.52),
  row('NVDA', 'Nvidia', 'stock', 'US', 10, 1420, 110.27),
  row('AAPL', 'Apple', 'stock', 'US', 4, 805, 268.83),
  row('KO', 'Coca-Cola', 'stock', 'US', 12, 610, 73.46),
  row('NFLX', 'Netflix', 'stock', 'US', 9, 640, 50.78),
  row('ASML', 'ASML', 'stock', 'EU', 0.6, 470, 1056.7),
];

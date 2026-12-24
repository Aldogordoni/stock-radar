import { describe, expect, it } from 'vitest';
import { readTrading212, splitLine } from './trading212';

const HEAD = 'Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Total,Currency (Total)';

describe('Trading 212 import', () => {
  it('reads quoted cells with commas and quotes', () => {
    expect(splitLine('a,"b, c","d ""e"""')).toEqual(['a', 'b, c', 'd "e"']);
  });
  it('takes the average cost out on a sell, whatever the order of the rows', () => {
    const { holdings } = readTrading212([HEAD,
      'Market sell,2026-03-01 10:00:00,US0378331005,AAPL,Apple,5,220,USD,900,GBP',
      'Market buy,2026-01-01 10:00:00,US0378331005,AAPL,Apple,10,200,USD,1500,GBP',
      'Limit buy,2026-02-01 10:00:00,US0378331005,AAPL,Apple,10,210,USD,1700,GBP'].join('\n'));
    expect(holdings).toHaveLength(1);
    expect(holdings[0]).toMatchObject({ symbol: 'AAPL', market: 'US', kind: 'stock', quantity: 15, cost_gbp: 2400, last_price_gbp: 180 });
  });
  it('leaves out closed holdings, deposits and dividends, and knows a London fund', () => {
    const { holdings } = readTrading212([HEAD,
      'Deposit,2026-01-01 09:00:00,,,,,,,2000,GBP',
      'Market buy,2026-01-01 10:00:00,IE00BFMXXD54,VUAG,"Vanguard S&P 500 (Acc)",2,100,GBP,200,GBP',
      'Dividend (Dividend),2026-01-05 10:00:00,US1912161007,KO,Coca-Cola,2,0.5,USD,0.8,GBP',
      'Market buy,2026-01-02 10:00:00,US1912161007,KO,Coca-Cola,2,60,USD,90,GBP',
      'Market sell,2026-01-09 10:00:00,US1912161007,KO,Coca-Cola,2,60,USD,95,GBP'].join('\r\n'));
    expect(holdings.map((h) => [h.symbol, h.kind, h.market])).toEqual([['VUAG', 'fund', 'LSE']]);
  });
  it('explains a file that is something else', () => {
    expect(readTrading212('Date,Amount\n1,2').problem).toContain('Trading 212 history export');
  });
});

import { describe, expect, it } from 'vitest';
import { toCalendarFile } from './calendar-file';
import { DEMO_HOLDINGS } from './demo';
import { MarketEvent } from './models';
import { portfolioVol, rangeOf, riseToBreakEven, usualMove } from './outlook';

describe('ranges', () => {
  it('has no width today and grows with the square root of time', () => {
    expect(rangeOf(100, 0.3, 0)).toEqual({ low: 100, high: 100 });
    const width = (d: number) => Math.log(rangeOf(100, 0.3, d).high / 100);
    expect(width(40) / width(10)).toBeCloseTo(2, 10);
  });
  it('is a yearly swing after a year', () => expect(Math.log(1 + usualMove(0.25, 365))).toBeCloseTo(0.25, 10));
  it('gives a mixed portfolio smaller swings than its parts', () => {
    const [fund, a, b] = DEMO_HOLDINGS;
    expect(portfolioVol([{ holding: a, weight: 1, vol: 0.4 }])).toBeCloseTo(0.4, 10);
    expect(portfolioVol([{ holding: a, weight: 0.5, vol: 0.4 }, { holding: b, weight: 0.5, vol: 0.4 }])).toBeLessThan(0.4);
    expect(portfolioVol([{ holding: fund, weight: 1, vol: 0.16 }])).toBeCloseTo(0.16, 10);
  });
  it('knows the rise back to cost', () => {
    expect(riseToBreakEven(50, 100)).toBe(1);
    expect(riseToBreakEven(120, 100)).toBe(0);
  });
});

describe('calendar file', () => {
  it('writes an all-day entry, also over a month end', () => {
    const e: MarketEvent = { id: 'x', day: '2027-01-31', time_text: '2pm', title: 'Rates, again', detail: 'a; b', kind: 'rates', symbol: null, confirmed: false, source_name: '', source_url: '' };
    const file = toCalendarFile([e]);
    expect(file).toContain('DTSTART;VALUE=DATE:20270131\r\nDTEND;VALUE=DATE:20270201');
    expect(file).toContain('SUMMARY:Rates\\, again (expected)');
  });
});

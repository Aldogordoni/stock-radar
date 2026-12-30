import { important, Item, summary } from '../../../supabase/functions/news/important';

const now = Date.parse('2026-12-30T12:00:00Z'), mine = new Map([['NVDA', 'Nvidia']]);
let n = 0;
const item = (title: string, source: string, more: Partial<Item> = {}): Item => ({ id: 's' + n++, title, url: 'https://example.com/' + n, source, published_at: '2026-12-30T11:50:00Z', symbols: [], topics: [], kind: 'News', tone: 'Neutral', ...more });

describe('important', () => {
  it('tells of serious news on a followed share, once', () => {
    const list = [item('Nvidia faces antitrust probe in France', 'WSJ', { symbols: ['NVDA'], summary: 'Officials raided an office. More follows' })], got = important(list, mine, [], 0, now);
    expect(got.map((a) => [a.level, a.symbol])).toEqual([[2, 'NVDA']]);
    expect(got[0].body).toBe('You follow Nvidia. Officials raided an office. Reported by WSJ.');
    expect(important(list, mine, got, 0, now)).toEqual([]);
    expect(important([...list, item('France opens antitrust probe of Nvidia', 'CNBC', { symbols: ['NVDA'] })], mine, got, 0, now)).toEqual([]);
  });
  it('leaves out small stories, comment and old news', () => {
    expect(important([
      item('Nvidia opens a new office', 'WSJ', { symbols: ['NVDA'] }), item('Why Nvidia stock plunged today', 'CNBC', { symbols: ['NVDA'] }), item('Tiny Corp wins lawsuit', 'RTTNews', { symbols: ['TINY'] }),
      item('Nvidia hit by data breach', 'WSJ', { symbols: ['NVDA'], published_at: '2026-12-30T08:00:00Z' }),
    ], mine, [], 0, now)).toEqual([]);
  });
  it('puts a shock that two outlets carry at the top level', () => {
    expect(important([item('US launches missile strike on Havana port', 'WSJ'), item('Missile strike hits Havana port, US says', 'CNBC')], mine, [], 0, now).map((a) => a.level)).toEqual([3]);
  });
  it('sums up the day', () => {
    const s = summary([item('Fed raises rates to fight inflation', 'WSJ'), item('Fed raises rates again', 'CNBC'), item('Nvidia sues a rival over patents', 'WSJ', { symbols: ['NVDA'] })], mine, '', ['Fed minutes'], now);
    expect(s.body.split('\n')).toHaveLength(3);
    expect(s.body).toContain('Today: Fed minutes.');
  });
});

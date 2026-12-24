import { unique } from './feed';
import { NewsItem } from './models';
import { talkedAbout } from './talked';

const now = Date.parse('2026-12-24T02:00:00Z');
const item = (id: string, title: string, symbols: string[], more: Partial<NewsItem> = {}): NewsItem => ({
  id, title, url: 'https://example.com/' + id, source: 'Wire', published_at: '2026-12-23T12:00:00+00:00', symbols, names: {}, topics: [], kind: 'News', tone: 'Neutral', general: false, added_at: '2026-12-23T12:05:00+00:00', ...more,
});

describe('feed', () => {
  it('shows a headline once, with every share it was filed under, newest first', () => {
    const list = unique([
      item('a', 'Chip stocks fall', ['AAA'], { published_at: '2026-12-23T10:00:00+00:00' }),
      item('b', 'Chip Stocks Fall!', ['BBB']),
      item('c', 'Other', [], { published_at: '2026-12-23T11:00:00+00:00' }),
      item('d', 'Unsafe', [], { url: 'javascript:alert(1)' }),
    ]);
    expect(list.map((n) => n.id)).toEqual(['c', 'a']);
    expect(list[1].symbols).toEqual(['AAA', 'BBB']);
  });
  it('counts shares that come up more than once and are not followed', () => {
    const list = talkedAbout([
      item('1', 'x', ['MU', 'MINE'], { names: { MU: 'Micron' } }), item('2', 'y', ['MU', 'SPY']), item('3', 'z', ['SPY', 'ONCE']),
      item('4', 'o', ['ONCE'], { kind: 'Opinion' }), item('5', 'old', ['ONCE'], { published_at: '2026-12-01T00:00:00+00:00' }),
    ], new Set(['MINE']), now);
    expect(list.map((t) => [t.symbol, t.name, t.count])).toEqual([['MU', 'Micron', 2]]);
  });
});

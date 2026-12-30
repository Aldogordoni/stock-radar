import { eventsOf, Told } from '../../../supabase/functions/news/events';
import { about, companiesIn, empty, kindOf, minor, named, parseFeed, tidy, toneOf, topicsOf } from '../../../supabase/functions/news/rules';

const tone = (t: string, source = 'Wire') => toneOf(t, kindOf(t, source, 'https://example.com/a'));
const kind = (t: string, source = 'Wire', url = 'https://example.com/a') => kindOf(t, source, url);

describe('news rules', () => {
  it('reads a Nasdaq feed', () => {
    const [a] = parseFeed(`<rss><item>
      <title>S&amp;P 500 rises as Example&amp;rsquo;s sales grow</title><link>https://www.nasdaq.com/articles/x?time=1</link>
      <pubDate>Wed, 23 Dec 2026 23:10:10 +0000</pubDate><dc:creator>RTTNews</dc:creator><nasdaq:tickers>NVDA,NVDA,AMD</nasdaq:tickers></item></rss>`, 'Nasdaq');
    expect(a).toMatchObject({ title: 'S&P 500 rises as Example’s sales grow', url: 'https://www.nasdaq.com/articles/x', source: 'RTTNews', tickers: ['NVDA', 'AMD'] });
    expect(new Date(a.at).toISOString()).toBe('2026-12-23T23:10:10.000Z');
  });
  it('gives a Seeking Alpha story one address and one key in both feeds', () => {
    const own = parseFeed(`<item><title>Chips</title><link>https://seekingalpha.com/symbol/NVDA/news?source=a</link><guid isPermaLink="false">https://seekingalpha.com/MarketCurrent:4686267</guid><pubDate>Wed, 23 Dec 2026 13:06:55 -0500</pubDate>
      <sa:stock>
        <sa:symbol>AMAT</sa:symbol>
        <sa:company_name>Applied Materials, Inc.</sa:company_name></sa:stock><sa:stock><sa:symbol>NVDA:CA</sa:symbol><sa:company_name>x</sa:company_name></sa:stock></item>`, 'Seeking Alpha')[0];
    const all = parseFeed('<item><title>Chips</title><link>https://seekingalpha.com/news/4686267-chips?utm=1</link><category domain="https://seekingalpha.com/symbol/WDS">wds</category><pubDate>Wed, 23 Dec 2026 13:06:55 -0500</pubDate></item>', 'Seeking Alpha')[0];
    expect(own.key).toBe(all.key);
    expect(own.url).toBe('https://seekingalpha.com/news/4686267');
    expect(own.tickers).toEqual(['AMAT']);
    expect(own.names).toEqual({ AMAT: 'Applied Materials' });
    expect(all.tickers).toEqual(['WDS']);
  });
  it('skips stories with no safe link or date', () => {
    expect(parseFeed('<item><title>a</title><link>http://x.com</link><pubDate>Wed, 23 Dec 2026 13:06:55 GMT</pubDate></item><item><title>b</title><link>https://x.com</link></item>', 'Nasdaq')).toEqual([]);
  });
  it('knows which shares a round-up is about', () => {
    const many = ['AAPL', 'NVDA', 'KO', 'SPY', 'QQQ', 'DIA', 'INTC', 'AMD', 'LUV', 'ALK'];
    expect(about('Nvidia lifts the market', many, { NVDA: 'Nvidia' })).toEqual(['NVDA']);
    expect(about('Stocks finish higher', many, {})).toEqual([]);
    expect(about('Stocks finish higher', ['KO', 'PEP'], {})).toEqual(['KO', 'PEP']);
    expect(named('Metals climb again', 'META', 'Meta Platforms')).toBe(false);
    expect(named('Advanced economies slow', 'AMD', 'Advanced Micro Devices')).toBe(false);
  });
  it('tells news, results, rumours and opinions apart', () => {
    expect(kind('Stock Market Today, Dec. 23: Nvidia Rises on Chip Order', 'The Motley Fool')).not.toBe('Opinion');
    expect(kind('Better Buy: Nvidia vs. AMD', 'The Motley Fool')).toBe('Opinion');
    expect(kind('Forget About The P/E', 'Seeking Alpha', 'https://seekingalpha.com/article/1-x')).toBe('Opinion');
    expect(kind('Example Corp in talks to buy a rival')).toBe('Rumour');
    expect(kind('Chips found in drones: report')).toBe('Rumour');
    expect(kind('Goosehead Insurance (GSHD) Q3 Earnings Lag Estimates', 'Zacks')).toBe('Results');
    expect(kind('FOMC statement', 'Federal Reserve', 'https://www.federalreserve.gov/x')).toBe('Official');
    expect(kind('Woodside sells gas stake')).toBe('News');
  });
  it('reads the tone from what happened, not from why', () => {
    expect(tone('Stocks Climb as Inflation Risks Ease and Bond Yields Decline')).toBe('Positive');
    expect(tone('Chip stocks under pressure as export curbs weigh on equipment makers')).toBe('Negative');
    expect(tone('Stock Market Today, Dec. 23: Nvidia Rises on Reports of an Order', 'The Motley Fool')).toBe('Positive');
    expect(tone('Nvidia rating lowered due to governance risk')).toBe('Negative');
    expect(tone('Will Apple fall in 2027?')).toBe('Neutral');
    expect(tone('Company names new finance chief')).toBe('Neutral');
    expect(tone('Stocks finish higher on lower bond yields')).toBe('Positive');
    expect(tone('Advanced Micro Devices declines 7% as tech stocks lose ground')).toBe('Negative');
    expect(tone('Company retreats 9% amid tech drop, as index inclusion rally cools')).toBe('Negative');
    expect(tone('Shares trim early losses')).toBe('Positive');
  });
  it('files stories under topics', () => {
    expect(topicsOf('Amazon goes nuclear to power AI data centers')).toEqual(['AI and chips', 'Energy']);
    expect(topicsOf('Company said to weigh a sale')).toEqual([]);
    expect(topicsOf('My 3 top stocks to buy for 2027')).toEqual([]);
  });
  it('takes the name of the column off a headline', () => {
    expect(tidy('Stock Market Today, Dec. 23: Nvidia Rises')).toBe('Nvidia Rises');
    expect(tidy('Stock market today is calm')).toBe('Stock market today is calm');
  });
  it('drops headlines that say nothing', () => {
    expect(empty('Singapore Stock Market Tipped To Open In The Green')).toBe(true);
    expect(empty('Higher Open Predicted For China Stock Market')).toBe(true);
    expect(empty('Oil prices slide after talks')).toBe(false);
  });
  it('finds companies by name, and tells Apple from an apple', () => {
    expect(companiesIn('Google says hacker stole code of two Gemini AI models').tickers).toEqual(['GOOGL']);
    expect(companiesIn('McDonald’s and Coca-Cola test new cups').tickers.sort()).toEqual(['KO', 'MCD']);
    expect(['Aviat Networks amends credit agreement', 'Marathon Petroleum bought by David Taylor in 401(k) account', 'Apple appoints new chief operating officer', 'Dollar holds firm'].map(minor)).toEqual([true, true, false, false]);
    expect(companiesIn('Modders unlock cores on RTX 4090 cards').tickers).toEqual([]);
    expect(companiesIn('An apple a day, says a meta study').tickers).toEqual([]);
  });
  it('reads a date without a time zone as UTC', () => {
    const [a] = parseFeed('<item><title>Oil dips</title><link>https://www.investing.com/news/x-1</link><pubDate>2026-12-29 22:36:35</pubDate></item>', 'Investing.com');
    expect(new Date(a.at).toISOString()).toBe('2026-12-29T22:36:35.000Z');
    expect(a.source).toBe('Investing.com');
  });
  it('drops advice columns, sport and fund payouts', () => {
    for (const t of ['My brother kindly took in our father. What can I do?', 'Corgi MSTR 2x Daily ETF declares $1.2231 dividend', 'Premier League: late goal decides derby', 'Why Uber (UBER) Dipped More Than Broader Market Today']) expect(empty(t)).toBe(true);
    for (const t of ['Trump says U.S. has total control of Hormuz', 'Meta recalls smart glasses', 'Oracle raises dividend']) expect(empty(t)).toBe(false);
  });
  it('puts stories on one event together, and leaves lookalikes apart', () => {
    const now = Date.parse('2026-12-30T00:00:00Z');
    const n = (id: string, source: string, title: string, topics: string[] = []): Told => ({ id, source, title, url: 'https://e.com/' + id, published_at: '2026-12-29T2' + id + ':00:00Z', symbols: [], topics, kind: 'News', tone: 'Neutral' });
    const list = eventsOf([
      n('0', 'WSJ', 'Singapore Charges Megaspeed Over Transfer of Servers With Nvidia AI Chips', ['AI and chips']),
      n('1', 'TechCrunch', 'Megaspeed now faces criminal charges in Singapore', ['AI and chips']),
      n('2', 'CNBC', 'Oil slips as tankers pass Hormuz again'),
      n('3', 'Seeking Alpha', 'Oracle GAAP EPS of $1.10, revenue of $20B'), n('3', 'Seeking Alpha', 'Nike GAAP EPS of $0.40, revenue of $12B'),
    ], now);
    expect(list[0].stories.map((s) => s.source).sort()).toEqual(['TechCrunch', 'WSJ']);
    expect(list).toHaveLength(4);
  });
});

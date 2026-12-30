import { Component } from '@angular/core';

@Component({
  selector: 'app-method',
  template: `
    <article class="section wrap">
      <h1>How it works</h1>
      <p class="lede">Stock Radar collects market news from more than 20 outlets, groups the stories on the same event, and explains what matters.</p>
      <h2>The analysis</h2>
      <p>The Today page starts with an analysis written by Claude, an AI model made by Anthropic. It reads the headlines and short descriptions that the outlets publish, not the full articles behind their paywalls. For each event it says what happened, why it matters, which shares it touches and what to watch. The time on top says when it was written, and the links lead to the reports it used.</p>
      <p>The arrows say which way a piece of news pushes a company. They are a judgement about the news, not a forecast of the price, and they can be wrong. The analysis is the same for everybody. Only your browser works out which of the shares are yours. Claude writes about Anthropic too, so read those items with that in mind.</p>
      <h2>Being covered right now</h2>
      <p>This part has no writing in between. Fixed rules put stories together when their headlines share rare words, then sort them by how many separate outlets carry the event and how fresh it is, with technology a little ahead.</p>
      <h2>The live feed</h2>
      <p>Every 10 minutes the site reads the public feeds of CNBC, The Wall Street Journal, MarketWatch, Investing.com, Fortune, TechCrunch, Tom’s Hardware, 9to5Mac, Al Jazeera, Sky News, Seeking Alpha, Nasdaq (which carries RTTNews, Barchart, Zacks, The Motley Fool and others), the Federal Reserve and the Bank of England. About 80 large companies of all sectors have a feed of their own, and so has every share you follow. Stories stay for 45 days, and each one opens on the publisher’s own site.</p>
      <p>A rumour is a headline with words such as “reportedly”, “in talks” or “sources”. An opinion piece comes from a commentary site or asks whether to buy. Those stay hidden until you ask for them.</p>
      <h2>Notifications</h2>
      <p>After each check the site looks for events worth an alert. It counts how many separate outlets carry the event, whether it names a share you follow, and whether the wording points to something serious, such as a takeover, an investigation, a breach, a forecast cut or a rate decision. Round-ups and comment don’t count. You get at most 8 normal alerts in 24 hours, plus the very biggest ones, and never two on the same event. These are fixed rules, so now and then one will miss something or pick a story you don’t care about.</p>
      <h2>The tone</h2>
      <p>Positive, neutral or negative comes from the wording of the headline alone, by fixed rules. It says how the news sounds, not where the price will go, and it can be wrong. Where the wording is unclear, the story stays unmarked.</p>
      <h2>Shares that come up often</h2>
      <p>The site counts shares you don’t follow that come up in at least two stories in three days. Being mentioned often is not a reason to buy.</p>
      <h2>The bands</h2>
      <p>Nobody can tell you where a share price will be. What can be measured is how much it usually moves. Each holding has a yearly swing: how much its price has varied over recent months. The band grows with the square root of time, so four months are twice as wide as one, not four times. The brighter band covers about 2 outcomes in 3, and the darker one about 19 in 20. Real markets have more extreme days than this maths expects, so once in a while a price ends far outside both.</p>
      <p>The bands are drawn around today’s value on purpose. They make no guess on direction.</p>
      <h2>The whole portfolio</h2>
      <p>Holdings don’t all fall on the same day, so a portfolio swings less than its parts. The site assumes two funds move almost together (0.88 out of 1), a fund and a company 0.6, and two companies 0.45. These are round figures, not measured for your exact mix.</p>
      <h2>If the market moves</h2>
      <p>The slider uses each holding’s usual reaction to the market, known as beta. A beta of 1.5 means it tends to move one and a half times as much. In a real crash, shares often fall more together than this suggests.</p>
      <h2>Where the data comes from</h2>
      <p>Prices, swings, analyst ratings and expected results dates for US shares come from Finnhub. London funds use the last price you entered unless daily London prices are connected. European shares use the price of their US listing. Dollar prices are turned into pounds at the European Central Bank’s daily rate. Rates, inflation, jobs and market holidays come from the official calendars, and each date links to its source.</p>
      <p>Where live data is missing, the site says so and uses rough estimates.</p>
      <h2>What it is not</h2>
      <p>It is not financial advice, and it never tells you to buy or sell. If you need advice on your own situation, speak to an adviser authorised by the Financial Conduct Authority.</p>
      <h2>Privacy</h2>
      <p>Your holdings are stored in a private database where each account can read only its own rows. The admin can approve people, but can’t open their portfolio on the site. If you turn on notifications, the address of your device is stored too, and is deleted when you turn them off or sign out. There are no adverts and no tracking.</p>
    </article>
  `,
  styles: `h2 { margin: 36px 0 8px; } p { max-width: 68ch; } p + p { margin-top: 12px; }`,
})
export class Method {}

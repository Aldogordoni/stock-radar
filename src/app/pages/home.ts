import { Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DEMO_HOLDINGS } from '../core/demo';
import { daysUntil, gbpWhole } from '../core/format';
import { MarketEvent, NewsItem } from '../core/models';
import { estimateOf, portfolioVol, rangeOf } from '../core/outlook';
import { FanChart } from '../ui/fan-chart';
import { StoryList } from '../ui/story-list';

@Component({
  selector: 'app-home',
  imports: [RouterLink, FanChart, StoryList],
  template: `
    <section class="hero">
      <div class="wrap">
        <h1>Every story on your shares, in one feed</h1>
        <p class="say">New headlines every 15 minutes for the shares you own. Each one shows its tone, and rumours are marked as rumours.</p>
        <p class="go"><a class="btn main" routerLink="/demo">Try the sample feed</a><a class="btn line" routerLink="/join">Join with an invite</a></p>
      </div>
    </section>
    <section class="section wrap two">
      <div>
        <h2>What a feed looks like</h2>
        <p class="lede">A sample from 22 and 23 December. Yours follows your own shares, and opinion pieces stay out until you ask for them.</p>
      </div>
      <app-story-list class="hold" [items]="stories()" [days]="false" [keep]="false" />
    </section>
    <section class="hero lower">
      <div class="wrap">
        <h2>Then see what it could mean for you</h2>
        <p class="say">How far your portfolio usually swings, with the dates that could move it pinned on. This is a sample portfolio, three months out: about 2 times in 3 it ends between {{ low }} and {{ high }}.</p>
        <app-fan-chart [value]="value" [vol]="vol" [events]="events()" name="The sample portfolio" />
      </div>
    </section>
    <section class="section wrap">
      <h2>What it answers</h2>
      <dl>
        <div><dt>What happened to my shares today?</dt><dd>News, results and rumours in one list, with what is new since your last visit marked.</dd></div>
        <div><dt>Is the news good or bad?</dt><dd>Each share has a small bar that shows how its headlines lean over three days.</dd></div>
        <div><dt>What else are people talking about?</dt><dd>Shares you don’t own that keep coming up. Follow one with a tap.</dd></div>
        <div><dt>What is coming up?</dt><dd>Results, share unlocks, rate decisions and market closures, each with its source.</dd></div>
        <div><dt>What if the market drops 20%?</dt><dd>Move a slider and see what each holding would do if it reacts as it usually has.</dd></div>
        <div><dt>Do I have to type it all in?</dt><dd>No. Import your Trading 212 history file, or add holdings by hand.</dd></div>
      </dl>
    </section>
  `,
  styles: `
    .hero { background: var(--deep); color: var(--on-deep); padding-block: clamp(32px, 6vw, 72px) 36px; }
    .lower { padding-top: 40px; }
    .say { font-size: 19px; color: var(--on-deep-soft); max-width: 56ch; margin: 14px 0 18px; }
    .go { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 22px; }
    .btn.main { background: var(--pin); border-color: var(--pin); color: #2b2205; }
    .btn.main:hover { background: #ffe09a; border-color: #ffe09a; }
    .btn.line { color: var(--on-deep); border-color: #ffffff59; }
    .btn.line:hover { background: #ffffff1a; border-color: #fff; }
    .hero :focus-visible { outline-color: #fff; }
    .hold { display: block; min-height: 520px; }
    .two { display: grid; gap: 28px 64px; grid-template-columns: minmax(0, 1fr); }
    dl { display: grid; gap: 26px 56px; margin-top: 24px; }
    dt { font-weight: 700; font-size: 19px; line-height: 1.3; }
    dd { color: var(--soft); margin-top: 6px; max-width: 48ch; }
    @media (min-width: 860px) {
      .two { grid-template-columns: 4fr 8fr; }
      dl { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
  `,
})
export class Home {
  private readonly parts = (() => {
    const value = DEMO_HOLDINGS.reduce((n, h) => n + h.quantity * h.last_price_gbp, 0);
    return { value, list: DEMO_HOLDINGS.map((holding) => ({ holding, weight: (holding.quantity * holding.last_price_gbp) / value, vol: estimateOf(holding)[0] })) };
  })();
  protected readonly value = this.parts.value;
  protected readonly vol = portfolioVol(this.parts.list);
  protected readonly low = gbpWhole(rangeOf(this.value, this.vol, 91).low);
  protected readonly high = gbpWhole(rangeOf(this.value, this.vol, 91).high);
  private readonly file = resource({
    loader: async ({ abortSignal }) => {
      const [events, news] = await Promise.all(['events', 'feed'].map(async (f) => (await fetch(`data/${f}.json`, { signal: abortSignal })).json()));
      return { events: events as MarketEvent[], news: news as NewsItem[] };
    },
  });
  protected readonly events = computed(() => (this.file.hasValue() ? this.file.value().events : []).filter((e) => daysUntil(e.day) >= 0));
  protected readonly stories = computed(() => (this.file.hasValue() ? this.file.value().news : []).filter((n) => n.kind !== 'Opinion' && !n.general).slice(0, 6));
}

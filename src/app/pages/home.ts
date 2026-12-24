import { Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DEMO_HOLDINGS } from '../core/demo';
import { daysUntil, gbpWhole } from '../core/format';
import { MarketEvent } from '../core/models';
import { estimateOf, portfolioVol, rangeOf } from '../core/outlook';
import { Store } from '../core/store';
import { DateList } from '../ui/date-list';
import { FanChart } from '../ui/fan-chart';

@Component({
  selector: 'app-home',
  imports: [RouterLink, FanChart, DateList],
  template: `
    <section class="hero">
      <div class="wrap">
        <h1>See what is ahead for your shares</h1>
        <p class="say">How far your portfolio usually swings, and every date that could move it. The band below is a sample portfolio, three months out.</p>
        <p class="go">
          @if (store.mode() === 'member') { <a class="btn main" routerLink="/outlook">Open my outlook</a> }
          @else { <a class="btn main" routerLink="/demo">Try the sample portfolio</a><a class="btn line" routerLink="/join">Join with an invite</a> }
        </p>
        <app-fan-chart [value]="value" [vol]="vol" [events]="events()" name="The sample portfolio" />
        <p class="key">Out of 3 times, it usually ends inside the brighter band 2 times: {{ low }} to {{ high }}. Gold pins are dates that could move it.</p>
      </div>
    </section>
    <section class="section wrap two">
      <div>
        <h2>The dates, before they happen</h2>
        <p class="lede">Results, share unlocks, interest rates, inflation and market closures, each with its source. Add them to your own calendar in one tap.</p>
      </div>
      <app-date-list class="hold" [events]="soon()" [linked]="false" />
    </section>
    <section class="section wrap">
      <h2>What it answers</h2>
      <dl>
        <div><dt>How bad could a normal month be?</dt><dd>Each holding gets a range from its own recent swings, not a price prediction.</dd></div>
        <div><dt>What is really moving my money?</dt><dd>A small, jumpy holding can cause more of the swings than a large fund. You see the split.</dd></div>
        <div><dt>What if the market drops 20%?</dt><dd>Move a slider and see what each holding would do if it reacts as it usually has.</dd></div>
        <div><dt>Am I as spread out as I think?</dt><dd>It points out shares you own twice: once directly, and once inside a fund.</dd></div>
        <div><dt>What are people saying?</dt><dd>News on your shares with its tone, and other shares linked to your themes, with rumours marked as rumours.</dd></div>
        <div><dt>Do I have to type it all in?</dt><dd>No. Import your Trading 212 history file, or add holdings by hand.</dd></div>
      </dl>
    </section>
  `,
  styles: `
    .hero { background: var(--deep); color: var(--on-deep); padding-block: clamp(28px, 5vw, 56px) 36px; }
    .say { font-size: 19px; color: var(--on-deep-soft); max-width: 52ch; margin-top: 14px; }
    .go { display: flex; flex-wrap: wrap; gap: 12px; margin: 22px 0 18px; }
    .btn.main { background: var(--pin); border-color: var(--pin); color: #2b2205; }
    .btn.main:hover { background: #ffe09a; border-color: #ffe09a; }
    .btn.line { color: var(--on-deep); border-color: #ffffff59; }
    .btn.line:hover { background: #ffffff1a; border-color: #fff; }
    .hero :focus-visible { outline-color: #fff; }
    .key { font-size: 15px; color: var(--on-deep-soft); margin-top: 14px; max-width: 70ch; }
    .hold { display: block; min-height: 440px; }
    .two { display: grid; gap: 28px 64px; grid-template-columns: minmax(0, 1fr); }
    dl { display: grid; gap: 26px 56px; margin-top: 24px; }
    dt { font-weight: 700; font-size: 19px; line-height: 1.3; }
    dd { color: var(--soft); margin-top: 6px; max-width: 48ch; }
    @media (min-width: 860px) {
      .two { grid-template-columns: 5fr 7fr; }
      dl { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
  `,
})
export class Home {
  protected readonly store = inject(Store);
  private readonly parts = (() => {
    const value = DEMO_HOLDINGS.reduce((n, h) => n + h.quantity * h.last_price_gbp, 0);
    return { value, list: DEMO_HOLDINGS.map((holding) => ({ holding, weight: (holding.quantity * holding.last_price_gbp) / value, vol: estimateOf(holding)[0] })) };
  })();
  protected readonly value = this.parts.value;
  protected readonly vol = portfolioVol(this.parts.list);
  protected readonly low = gbpWhole(rangeOf(this.value, this.vol, 91).low);
  protected readonly high = gbpWhole(rangeOf(this.value, this.vol, 91).high);
  private readonly file = resource({ loader: async ({ abortSignal }) => (await (await fetch('data/events.json', { signal: abortSignal })).json()) as MarketEvent[] });
  protected readonly events = computed(() => (this.file.hasValue() ? this.file.value() : []).filter((e) => daysUntil(e.day) >= 0));
  protected readonly soon = computed(() => this.events().filter((e) => ['results', 'rates', 'data'].includes(e.kind)).slice(0, 5));
}

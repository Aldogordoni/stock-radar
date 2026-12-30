import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { Api } from '../core/api';
import { dayText, gbp, gbpChange, pct, pctChange, quarterText, stampText } from '../core/format';
import { Feed } from '../core/feed';
import { INSIDE, riseToBreakEven, usualMove } from '../core/outlook';
import { Store } from '../core/store';
import { DateList } from '../ui/date-list';
import { EventList } from '../ui/event-list';
import { StoryList } from '../ui/story-list';

@Component({
  selector: 'app-stock',
  imports: [DateList, EventList, StoryList],
  template: `
    <section class="hero">
      <div class="wrap">
        <h1>{{ name() }}</h1>
        <p class="say num">{{ mood() }}@if (p(); as p) { One share is {{ exact(p.price) }}@if (p.change !== null) {, {{ percent(p.change) }} on the day}. }@if (dates()[0]; as e) { Next date: {{ e.title }}, {{ day(e.day) }}. }</p>
        @if (store.mode() !== 'visitor' && !p()) { <p class="go"><button type="button" class="btn line" (click)="follow()">{{ store.followed().has(symbol()) ? 'Stop following' : 'Follow' }}</button></p> }
        @if (saved()) { <p class="say" aria-live="polite">{{ saved() }}</p> }
      </div>
    </section>
    <section class="section wrap cols">
      <div>
        @if (told().length) { <h2>In today’s analysis</h2> <app-event-list class="told" [events]="told()" /> }
        <h2>{{ told().length ? 'All its stories' : 'Its stories' }}</h2>
        @if (news().length) { <app-story-list [items]="news()" [keep]="!feed.limited()" /> }
        @else { <p class="lede">{{ p()?.holding?.kind === 'fund' ? 'Funds have no news of their own. The Today page covers what moves them.' : feed.loaded() ? (feed.limited() ? 'None among the newest stories. Sign in for the full feed.' : 'No stories in the last few days.') : 'Loading news…' }}</p> }
      </div>
      <div class="side">
        <h2>What could move it</h2>
        @if (dates().length) { <app-date-list [events]="dates()" [full]="true" [linked]="false" /> }
        @else { <p class="soft">{{ p()?.holding?.kind === 'fund' ? 'A fund has no results day. It moves with the companies in it and with interest rates.' : 'No date is known for this company yet.' }}</p> }
        @if (rating(); as r) {
          <h3>{{ r.buy }} of {{ r.total }} analysts say buy</h3>
          <div class="rate" role="img" [attr.aria-label]="r.buy + ' buy, ' + r.hold + ' hold, ' + r.sell + ' sell'"><i class="b" [style.flex]="r.buy"></i><i class="h" [style.flex]="r.hold"></i><i class="s" [style.flex]="r.sell"></i></div>
          <p class="small soft">{{ r.hold }} say hold and {{ r.sell }} say sell. Analysts lean towards buy in general, so watch for changes rather than the level.</p>
        }
        @if (past().length) {
          <h3>Beat forecasts in {{ beats() }} of its last {{ past().length }} results</h3>
          <ul class="past">@for (h of past(); track h.period) { <li class="num"><span>{{ h.when }}</span><span class="soft">{{ h.actual }} against {{ h.estimate }}</span><strong [class.rise]="h.up" [class.fall]="!h.up">{{ h.up ? 'Beat' : 'Missed' }}</strong></li> }</ul>
        }
        @if (p(); as p) {
          <details>
            <summary>Your holding</summary>
            <dl>
              <div><dt>Worth now</dt><dd class="num">{{ exact(p.value) }}</dd></div>
              <div><dt>Since you bought</dt><dd class="num">{{ change(p.gain) }}, {{ percent(p.gainPct) }}</dd></div>
              <div><dt>Share of your money</dt><dd class="num">{{ share(p.weight) }}</dd></div>
              <div><dt>Usual swing in a month</dt><dd class="num">within {{ share(month()) }}</dd></div>
              @if (rise() > 0) { <div><dt>Rise needed to get back to what you paid</dt><dd class="num">{{ share(rise()) }}</dd></div> }
              <div><dt>If the market falls 10%</dt><dd class="num">about {{ percent(p.beta * -0.1) }}</dd></div>
              @if (place() !== null) { <div><dt>Between its lowest and highest price in a year</dt><dd><span class="year"><i [style.left.%]="place()"></i></span></dd></div> }
              @if (insideOf().length) { <div><dt>Also inside your funds</dt><dd>{{ insideOf().join(', ') }}</dd></div> }
            </dl>
            <p class="small soft">Price from {{ stamp(p.priceAt) }}. {{ p.volMeasured ? 'The swing is measured from recent prices.' : 'The swing is a rough estimate.' }}</p>
            <label class="field"><span>Why I own it, and what would change my mind</span>
              <textarea maxlength="2000" autocomplete="off" [value]="p.holding.note" (change)="note($any($event.target).value)"></textarea></label>
            <h3>Price alerts</h3>
            <form (submit)="alert($event)">
              <label class="sr" for="dir">Direction</label><select id="dir" name="dir" class="box"><option value="below">Below</option><option value="above">Above</option></select>
              <label class="sr" for="at">Price of one share in pounds</label><input id="at" name="at" class="box" type="number" inputmode="decimal" step="any" min="0" placeholder="£…" autocomplete="off" />
              <button class="btn">Set</button>
            </form>
            <p class="small soft">You see a price alert on the Today page when you open the site. Your phone gets news alerts, not these.</p>
            <ul class="set">@for (a of alerts(); track a.id) { <li><span class="num">{{ a.direction === 'above' ? 'Above' : 'Below' }} {{ exact(a.price_gbp) }}</span><button type="button" class="btn plain" (click)="drop(a.id)">Remove</button></li> }</ul>
          </details>
        }
      </div>
    </section>
  `,
  styles: `
    .hero { background: var(--deep); color: var(--on-deep); padding-block: clamp(20px, 4vw, 44px) 24px; }
    .hero :focus-visible { outline-color: var(--pin); }
    .say { color: var(--on-deep-soft); margin-top: 10px; max-width: 70ch; }
    .go { margin-top: 16px; }
    .btn.line { color: var(--on-deep); border-color: #ffffff59; }
    .btn.line:hover { background: #ffffff1a; border-color: #fff; }
    .told { margin-bottom: 36px; }
    details { margin-top: 30px; border-top: 1px solid var(--line); }
    summary { cursor: pointer; min-height: 52px; display: flex; align-items: center; justify-content: space-between; font-weight: 700; font-size: 19px; list-style: none; }
    summary::-webkit-details-marker { display: none; }
    summary::after { content: ''; width: 9px; height: 9px; margin-right: 6px; border: solid currentColor; border-width: 0 2px 2px 0; transform: translateY(-2px) rotate(45deg); }
    details[open] summary::after { transform: translateY(2px) rotate(225deg); }
    details .field { margin-top: 18px; }
    .cols { display: grid; gap: 40px 64px; }
    .cols h2 { margin-bottom: 14px; }
    .side h3 { margin: 26px 0 8px; font-size: 19px; }
    dl div { display: grid; grid-template-columns: 1fr minmax(90px, auto); gap: 16px; align-items: center; padding: 11px 0; border-top: 1px solid var(--line); }
    dl div:last-child { border-bottom: 1px solid var(--line); }
    dt { color: var(--soft); }
    dd { font-weight: 700; text-align: right; }
    .year { display: block; position: relative; width: 120px; height: 8px; border-radius: 4px; background: var(--line); margin: 6px 0 6px auto; }
    .year i { position: absolute; top: -5px; width: 18px; height: 18px; margin-left: -9px; border-radius: 50%; background: #0b6f79; border: 3px solid var(--paper); }
    .rate { display: flex; gap: 3px; height: 14px; border-radius: 7px; overflow: hidden; margin-bottom: 8px; }
    .rate .b { background: #2f929a; } .rate .h { background: light-dark(#b9c9c6, #4d6865); } .rate .s { background: #b92c1b; }
    .past li, .set li { display: grid; grid-template-columns: 1fr auto auto; gap: 16px; align-items: center; padding: 8px 0; border-top: 1px solid var(--line); }
    .set { margin-top: 10px; } .set li { grid-template-columns: 1fr auto; padding: 2px 0; }
    form { display: grid; grid-template-columns: 110px 1fr auto; gap: 10px; margin-bottom: 8px; }
    @media (min-width: 900px) { .cols { grid-template-columns: minmax(0, 7fr) minmax(0, 4fr); } }
  `,
})
export class Stock {
  protected readonly store = inject(Store);
  protected readonly feed = inject(Feed);
  private readonly api = inject(Api);
  /** From the address */
  readonly symbol = input.required<string>();
  protected readonly saved = signal('');
  protected readonly exact = gbp;
  protected readonly change = gbpChange;
  protected readonly share = pct;
  protected readonly percent = pctChange;
  protected readonly stamp = stampText;

  protected readonly p = computed(() => this.store.position(this.symbol()));
  protected readonly month = computed(() => usualMove(this.p()?.vol ?? 0, 30));
  protected readonly rise = computed(() => riseToBreakEven(this.p()?.value ?? 0, this.p()?.holding.cost_gbp ?? 0));
  protected readonly dates = computed(() => this.store.events().filter((e) => e.symbol === this.symbol() || (this.p()?.holding.kind === 'fund' && e.kind === 'rates')).slice(0, 6));
  protected readonly place = computed(() => { const p = this.p(); return p?.high && p.low && p.high > p.low ? Math.max(2, Math.min(98, ((p.price - p.low) / (p.high - p.low)) * 100)) : null; });
  protected readonly insideOf = computed(() => this.store.holdings().filter((h) => INSIDE[h.symbol]?.includes(this.symbol())).map((h) => h.symbol));
  protected readonly alerts = computed(() => this.store.alerts().filter((a) => a.symbol === this.symbol()));

  protected readonly detail = resource({
    params: () => (this.store.mode() === 'member' && this.p()?.holding.kind === 'stock' ? this.symbol() : undefined),
    loader: ({ params }) => this.api.detail(params),
  });
  private readonly more = computed(() => (this.detail.hasValue() ? this.detail.value() : null));
  protected readonly rating = computed(() => {
    const r = this.more()?.ratings[0];
    if (!r) return null;
    const buy = r.strongBuy + r.buy, sell = r.sell + r.strongSell, total = buy + r.hold + sell;
    return total ? { buy, hold: r.hold, sell, total } : null;
  });
  protected readonly past = computed(() => (this.more()?.history ?? []).filter((h) => h.actual !== null && h.estimate !== null).map((h) => ({ ...h, up: h.actual! >= h.estimate!, when: quarterText(h.period) })));
  protected readonly name = computed(() => {
    const s = this.symbol(), known = (l: { symbol: string; name: string }[]) => l.find((x) => x.symbol === s)?.name;
    return this.p()?.holding.name || known(this.store.watchlist()) || known(this.feed.analysis()?.body.look_out ?? []) || this.feed.items().find((n) => n.names[s])?.names[s] || this.told()[0]?.effects.find((x) => x.symbol === s)?.name || s;
  });
  protected readonly told = computed(() => (this.feed.analysis()?.body.events ?? []).filter((e) => e.effects.some((x) => x.symbol === this.symbol())));
  protected readonly mood = computed(() => {
    const list = this.news().filter((n) => Date.now() - Date.parse(n.published_at) < 3 * 86_400_000), up = list.filter((n) => n.tone === 'Positive').length, down = list.filter((n) => n.tone === 'Negative').length;
    return list.length ? `${list.length} ${list.length === 1 ? 'story' : 'stories'} in 3 days, ${up} positive and ${down} negative.` : '';
  });
  protected readonly beats = computed(() => this.past().filter((h) => h.up).length);
  protected readonly news = computed(() => this.feed.items().filter((n) => n.symbols.includes(this.symbol()) && n.kind !== 'Opinion').slice(0, 60));
  protected readonly day = (iso: string) => dayText(iso).replace(/^\w+,? /, '');

  protected async follow(): Promise<void> {
    const symbol = this.symbol();
    this.saved.set('');
    try { await (this.store.followed().has(symbol) ? this.store.unwatch(symbol) : this.store.watch({ symbol, name: this.name() === symbol ? '' : this.name() })); }
    catch { this.saved.set('That wasn’t saved. Try again.'); }
  }
  protected async note(text: string): Promise<void> {
    const p = this.p();
    if (!p) return;
    this.saved.set('Saving…');
    try { await this.store.note(p.holding, text.slice(0, 2000)); this.saved.set('Saved'); } catch { this.saved.set('This wasn’t saved. Check your connection and change it again.'); }
  }
  protected async alert(e: Event): Promise<void> {
    e.preventDefault();
    const f = e.target as HTMLFormElement, at = f.elements.namedItem('at') as HTMLInputElement, dir = f.elements.namedItem('dir') as HTMLSelectElement;
    if (!(+at.value > 0)) { at.focus(); return; }
    try { await this.store.addAlert({ symbol: this.symbol(), direction: dir.value === 'above' ? 'above' : 'below', price_gbp: +at.value }); at.value = ''; } catch { this.saved.set('The alert wasn’t saved. Try again.'); }
  }
  protected async drop(id: string): Promise<void> {
    try { await this.store.removeAlert(id); } catch { this.saved.set('The alert is still there. Try again.'); }
  }
}

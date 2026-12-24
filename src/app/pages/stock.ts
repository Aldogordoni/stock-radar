import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { ago, gbp, gbpChange, pct, pctChange, qty, quarterText, safeUrl, stampText } from '../core/format';
import { INSIDE, rangeOf, riseToBreakEven, usualMove } from '../core/outlook';
import { Store } from '../core/store';
import { DateList } from '../ui/date-list';
import { FanChart } from '../ui/fan-chart';

@Component({
  selector: 'app-stock',
  imports: [RouterLink, FanChart, DateList],
  template: `
    @if (p(); as p) {
      <section class="hero">
        <div class="wrap">
          <p class="back"><a routerLink="/holdings">All holdings</a></p>
          <h1>{{ p.holding.name || p.holding.symbol }} usually stays within {{ share(month()) }} over a month</h1>
          <p class="say num">Your {{ shares(p.holding.quantity) }} shares are worth {{ exact(p.value) }}, {{ change(p.gain) }} ({{ percent(p.gainPct) }}). One share is {{ exact(p.price) }}@if (p.change !== null) {, {{ percent(p.change) }} on the day}.</p>
          <app-fan-chart [value]="p.value" [vol]="p.vol" [days]="91" [events]="dates()" [name]="p.holding.name" />
          <p class="key">Three months ahead. About 2 times in 3 your holding ends between {{ exact(range().low) }} and {{ exact(range().high) }}, if it swings as it has lately. {{ p.volMeasured ? 'Measured from its recent prices.' : 'This uses a rough estimate of its swings.' }} Price from {{ stamp(p.priceAt) }}.</p>
        </div>
      </section>
      <section class="section wrap cols">
        <div>
          <h2>What could move it</h2>
          @if (dates().length) { <app-date-list [events]="dates()" [full]="true" [linked]="false" /> }
          @else { <p class="lede">{{ p.holding.kind === 'fund' ? 'A fund has no results day. It moves with the companies in it and with interest rates.' : 'No date is known for this company yet.' }}</p> }
        </div>
        <div class="side">
          <h2>Where it stands</h2>
          <dl>
            <div><dt>Share of your money</dt><dd class="num">{{ share(p.weight) }}</dd></div>
            @if (rise() > 0) { <div><dt>Rise needed to get back to what you paid</dt><dd class="num">{{ share(rise()) }}</dd></div> }
            <div><dt>If the market falls 10%</dt><dd class="num">about {{ percent(p.beta * -0.1) }}</dd></div>
            @if (place() !== null) { <div><dt>Between its lowest and highest price in a year</dt><dd><span class="year"><i [style.left.%]="place()"></i></span></dd></div> }
            @if (insideOf().length) { <div><dt>Also inside your funds</dt><dd>{{ insideOf().join(', ') }}</dd></div> }
          </dl>
          @if (rating(); as r) {
            <h3>{{ r.buy }} of {{ r.total }} analysts say buy</h3>
            <div class="rate" role="img" [attr.aria-label]="r.buy + ' buy, ' + r.hold + ' hold, ' + r.sell + ' sell'"><i class="b" [style.flex]="r.buy"></i><i class="h" [style.flex]="r.hold"></i><i class="s" [style.flex]="r.sell"></i></div>
            <p class="small soft">{{ r.hold }} say hold and {{ r.sell }} say sell. Analysts lean towards buy in general, so watch for changes rather than the level.</p>
          }
          @if (past().length) {
            <h3>Beat forecasts in {{ beats() }} of its last {{ past().length }} results</h3>
            <ul class="past">@for (h of past(); track h.period) { <li class="num"><span>{{ h.when }}</span><span class="soft">{{ h.actual }} against {{ h.estimate }}</span><strong [class.rise]="h.up" [class.fall]="!h.up">{{ h.up ? 'Beat' : 'Missed' }}</strong></li> }</ul>
          }
        </div>
      </section>
      <section class="section wrap cols">
        <div>
          <h2>News</h2>
          <ul class="news">
            @for (n of news(); track n.url) { <li><h3><a [href]="n.url" target="_blank" rel="noopener">{{ n.title }}</a></h3><p class="small soft">{{ n.source }}, {{ n.age }}@if (n.mood) { <span class="mood {{ n.mood }}">{{ n.mood }}</span> }</p></li> }
            @empty { <li class="soft">{{ detail.isLoading() ? 'Loading news…' : 'No recent stories found.' }}</li> }
          </ul>
        </div>
        <div class="side">
          <h2>My plan</h2>
          <label class="field"><span>Why I own it, and what would change my mind</span>
            <textarea maxlength="2000" autocomplete="off" [value]="p.holding.note" (change)="note($any($event.target).value)"></textarea>
            <small aria-live="polite">{{ saved() || 'Writing it down now helps when the price is jumping around.' }}</small></label>
          <h3>Price alerts</h3>
          <form (submit)="alert($event)">
            <label class="sr" for="dir">Direction</label><select id="dir" name="dir" class="box"><option value="below">Below</option><option value="above">Above</option></select>
            <label class="sr" for="at">Price of one share in pounds</label><input id="at" name="at" class="box" type="number" inputmode="decimal" step="any" min="0" placeholder="£…" autocomplete="off" />
            <button class="btn">Set</button>
          </form>
          <p class="small soft">You see an alert on your outlook when you open the site. It can’t notify you while it is closed.</p>
          <ul class="set">@for (a of alerts(); track a.id) { <li><span class="num">{{ a.direction === 'above' ? 'Above' : 'Below' }} {{ exact(a.price_gbp) }}</span><button type="button" class="btn plain" (click)="drop(a.id)">Remove</button></li> }</ul>
        </div>
      </section>
    } @else {
      <section class="section wrap"><h1>{{ store.loading() ? 'Loading…' : 'You don’t hold ' + symbol() }}</h1><p class="lede"><a routerLink="/holdings">Back to your holdings</a></p></section>
    }
  `,
  styles: `
    .hero { background: var(--deep); color: var(--on-deep); padding-block: 18px 30px; }
    .hero a { color: var(--on-deep-soft); }
    .hero :focus-visible { outline-color: var(--pin); }
    .back { margin-bottom: 8px; font-size: 16px; }
    .back a { display: inline-flex; align-items: center; min-height: 44px; }
    h1 { max-width: 22ch; }
    .say { color: var(--on-deep-soft); margin: 12px 0 16px; max-width: 70ch; }
    .key { font-size: 15px; color: var(--on-deep-soft); margin-top: 14px; max-width: 78ch; }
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
    .news li { padding: 13px 0; border-top: 1px solid var(--line); }
    .news a { color: inherit; text-decoration: none; } .news a:hover { text-decoration: underline; }
    .mood { margin-left: 10px; }
    form { display: grid; grid-template-columns: 110px 1fr auto; gap: 10px; margin-bottom: 8px; }
    @media (min-width: 900px) { .cols { grid-template-columns: 7fr 5fr; } }
  `,
})
export class Stock {
  protected readonly store = inject(Store);
  private readonly api = inject(Api);
  /** From the address */
  readonly symbol = input.required<string>();
  protected readonly saved = signal('');
  protected readonly exact = gbp;
  protected readonly change = gbpChange;
  protected readonly share = pct;
  protected readonly percent = pctChange;
  protected readonly shares = qty;
  protected readonly stamp = stampText;

  protected readonly p = computed(() => this.store.position(this.symbol()));
  protected readonly month = computed(() => usualMove(this.p()?.vol ?? 0, 30));
  protected readonly range = computed(() => rangeOf(this.p()?.value ?? 0, this.p()?.vol ?? 0, 91));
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
  protected readonly beats = computed(() => this.past().filter((h) => h.up).length);
  protected readonly news = computed(() => {
    const scanned = this.store.scans().flatMap((s) => s.news).filter((n) => n.symbol === this.symbol()).map((n) => ({ title: n.title, source: n.source, url: safeUrl(n.url), age: ago(n.when), mood: ['Positive', 'Neutral', 'Negative'].includes(n.mood ?? '') ? n.mood! : '' }));
    const live = (this.more()?.news ?? []).map((n) => ({ title: n.title, source: n.source, url: safeUrl(n.url), age: ago(n.at), mood: '' }));
    const seen = new Set<string>();
    return [...scanned, ...live].filter((n): n is typeof n & { url: string } => !!n.url && !seen.has(n.url) && !!seen.add(n.url)).slice(0, 12);
  });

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

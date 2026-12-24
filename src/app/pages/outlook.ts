import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { gbp, gbpChange, gbpWhole, listText, pct, pctChange, stampText } from '../core/format';
import { rangeOf, riseToBreakEven, togetherness, usualMove } from '../core/outlook';
import { Store } from '../core/store';
import { DateList } from '../ui/date-list';
import { FanChart } from '../ui/fan-chart';

const PERIODS = [
  { days: 30, name: '1 month', words: 'month' },
  { days: 91, name: '3 months', words: '3 months' },
  { days: 365, name: '1 year', words: 'year' },
];

@Component({
  selector: 'app-outlook',
  imports: [RouterLink, FanChart, DateList],
  template: `
    @if (!store.positions().length) {
      <section class="section wrap">
        <h1>{{ store.loading() ? 'Loading your portfolio…' : 'Add your holdings to see what is ahead' }}</h1>
        @if (!store.loading()) {
          <p class="lede">Import your Trading 212 history file or add holdings by hand. Then this page shows your range, your dates and what moves your money.</p>
          <p class="gap"><a class="btn main" routerLink="/holdings">Add holdings</a></p>
        }
      </section>
    } @else {
      <section class="hero">
        <div class="wrap">
          <h1>{{ money(store.total()) }} today. In a usual {{ period().words }} it stays within {{ money(move()) }} of that</h1>
          <div class="row">
            <p class="num">{{ change(store.gain()) }} since you bought, {{ share(store.gain() / store.cost()) }}</p>
            <div class="pick" role="group" aria-label="How far ahead">
              @for (p of periods; track p.days) { <button type="button" [attr.aria-pressed]="p.days === days()" (click)="days.set(p.days)">{{ p.name }}</button> }
            </div>
          </div>
          <app-fan-chart [value]="store.total()" [vol]="store.vol()" [days]="days()" [events]="own()" name="Your portfolio" />
          <p class="key">About 2 times in 3 it ends inside the brighter band, and 19 in 20 inside the darker one. The bands show size, not direction. {{ basis() }}</p>
        </div>
      </section>

      @if (store.ringing().length) {
        <section class="wrap alerts" role="status">
          @for (a of store.ringing(); track a.id) { <p><a class="sym" [routerLink]="['/stock', a.symbol]">{{ a.symbol }}</a> is {{ a.direction }} {{ exact(a.price_gbp) }}, the price you set.</p> }
        </section>
      }

      <section class="section wrap">
        <div class="head"><h2>Next dates for you</h2><a routerLink="/dates">All dates</a></div>
        <app-date-list [events]="soon()" />
      </section>

      <section class="section wrap">
        <div class="head"><h2>{{ driverLine() }}</h2></div>
        <p class="lede">Each holding’s share of your money, and its share of your ups and downs.</p>
        <table>
          <thead><tr><th scope="col">Holding</th><th scope="col">Of your money</th><th scope="col">Of your swings</th></tr></thead>
          <tbody>
            @for (d of drivers(); track d.symbol) {
              <tr>
                <th scope="row"><a class="sym" [routerLink]="['/stock', d.symbol]">{{ d.symbol }}</a></th>
                <td><span class="track"><i [style.width.%]="d.money * scale()"></i></span><span class="num">{{ share(d.money) }}</span></td>
                <td><span class="track"><i class="swing" [style.width.%]="d.swing * scale()"></i></span><span class="num">{{ share(d.swing) }}</span></td>
              </tr>
            }
          </tbody>
        </table>
      </section>

      <section class="section wrap what-if">
        <div>
          <h2>If the market {{ market() < 0 ? 'fell' : 'rose' }} {{ abs() }}%, you would be near {{ money(after().total) }}</h2>
          <p class="lede">That is {{ change(after().total - store.total()) }}. It assumes each holding reacts as strongly as it usually has. Real falls are messier.</p>
          <label class="slide"><span>Market move: <strong class="num">{{ market() > 0 ? '+' : '' }}{{ market() }}%</strong></span>
            <input type="range" min="-40" max="30" step="5" [value]="market()" (input)="market.set(+$any($event.target).value)" /></label>
        </div>
        <ol class="hits">
          @for (h of after().list; track h.symbol) { <li><span class="sym">{{ h.symbol }}</span><span class="soft num">{{ percent(h.move) }}</span><strong class="num" [class.rise]="h.change > 0" [class.fall]="h.change < 0">{{ change(h.change) }}</strong></li> }
        </ol>
      </section>

      <section class="section wrap">
        <h2>Worth knowing about this portfolio</h2>
        <ul class="facts">@for (f of facts(); track f.title) { <li><h3>{{ f.title }}</h3><p class="soft">{{ f.text }}</p></li> }</ul>
      </section>
    }
  `,
  styles: `
    .gap { margin-top: 20px; }
    .hero { background: var(--deep); color: var(--on-deep); padding-block: clamp(24px, 4vw, 48px) 30px; }
    h1 { max-width: 24ch; }
    .hero .row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 24px; margin: 14px 0 16px; color: var(--on-deep-soft); }
    .pick { display: flex; background: #ffffff1a; border-radius: 999px; padding: 4px; }
    .pick button { border: 0; background: none; color: var(--on-deep); font-weight: 600; font-size: 15px; min-height: 40px; padding: 0 16px; border-radius: 999px; }
    .pick button[aria-pressed='true'] { background: var(--on-deep); color: #08393e; }
    .hero :focus-visible { outline-color: var(--pin); }
    .key { font-size: 15px; color: var(--on-deep-soft); margin-top: 14px; max-width: 78ch; }
    .alerts { padding-top: 24px; display: grid; gap: 8px; }
    table { width: 100%; border-collapse: collapse; margin-top: 18px; }
    thead th { font-size: 15px; font-weight: 600; color: var(--soft); text-align: left; padding: 0 0 8px; }
    tbody th { text-align: left; width: 92px; padding: 7px 0; }
    td { width: 50%; padding: 7px 0 7px 14px; }
    td .num { font-size: 15px; font-weight: 600; margin-left: 10px; }
    td { white-space: nowrap; }
    .track { display: inline-block; width: calc(100% - 58px); height: 12px; vertical-align: middle; }
    .track i { display: block; height: 100%; min-width: 2px; background: #2f929a; border-radius: 3px; }
    .track .swing { background: #d9a52e; }
    .what-if { display: grid; gap: 24px 64px; }
    .slide { display: grid; gap: 10px; margin-top: 22px; max-width: 460px; }
    input[type='range'] { width: 100%; height: 44px; accent-color: #0b6f79; margin: 0; }
    .hits li { display: grid; grid-template-columns: 74px 1fr auto; gap: 14px; align-items: center; padding: 9px 0; border-top: 1px solid var(--line); }
    .hits li:last-child { border-bottom: 1px solid var(--line); }
    .facts { display: grid; gap: 24px 56px; margin-top: 20px; }
    .facts h3 { font-size: 19px; }
    .facts p { margin-top: 4px; max-width: 60ch; }
    @media (min-width: 860px) {
      .what-if { grid-template-columns: 7fr 5fr; }
      .facts { grid-template-columns: 1fr 1fr; }
    }
  `,
})
export class Outlook {
  protected readonly store = inject(Store);
  protected readonly periods = PERIODS;
  protected readonly days = signal(91);
  protected readonly market = signal(-20);
  protected readonly abs = computed(() => Math.abs(this.market()));
  protected readonly period = computed(() => PERIODS.find((p) => p.days === this.days()) ?? PERIODS[1]);
  protected readonly move = computed(() => rangeOf(this.store.total(), this.store.vol(), this.days()).high - this.store.total());
  protected readonly money = gbpWhole;
  protected readonly exact = gbp;
  protected readonly change = gbpChange;
  protected readonly share = pct;
  protected readonly percent = pctChange;

  protected readonly own = computed(() => this.store.mine());
  protected readonly soon = computed(() => this.store.mine().filter((e) => e.kind !== 'market').slice(0, 7));
  protected readonly basis = computed(() => {
    const share = this.store.measured(), live = this.store.positions().some((p) => p.live);
    const swings = share > 0.95 ? 'Swings are measured from recent prices.' : share > 0.02 ? `Swings are measured for ${pct(share)} of your money and estimated for the rest.` : 'Swings are rough estimates until live data is connected.';
    return `${swings} ${live ? 'Prices are live where available' : `Prices are from ${stampText(this.store.pricedAt())}`}.`;
  });

  protected readonly drivers = computed(() => {
    const list = this.store.positions(), total = this.store.vol() ** 2 || 1;
    return list.map((a) => ({
      symbol: a.holding.symbol, name: a.holding.name || a.holding.symbol, money: a.weight,
      swing: list.reduce((n, b) => n + a.weight * b.weight * a.vol * b.vol * togetherness(a.holding, b.holding), 0) / total,
    })).sort((a, b) => b.swing - a.swing);
  });
  protected readonly scale = computed(() => 100 / Math.max(...this.drivers().flatMap((d) => [d.money, d.swing]), 0.01));
  protected readonly driverLine = computed(() => {
    const jumpy = [...this.drivers()].filter((d) => d.swing > 0.04).sort((a, b) => b.swing / b.money - a.swing / a.money)[0];
    return jumpy && jumpy.swing > jumpy.money * 1.3 ? `${jumpy.name} is ${pct(jumpy.money)} of your money but ${pct(jumpy.swing)} of your swings` : 'What moves your money';
  });
  protected readonly after = computed(() => {
    const list = this.store.positions().map((p) => {
      const move = Math.max(-0.95, (p.beta * this.market()) / 100);
      return { symbol: p.holding.symbol, move, change: p.value * move };
    });
    return { total: this.store.total() + list.reduce((n, x) => n + x.change, 0), list: [...list].sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 6) };
  });

  protected readonly facts = computed(() => {
    const out: { title: string; text: string }[] = [], list = this.store.positions(), { funds, stocks } = this.store.overlap();
    if (funds.length && stocks.length) {
      const names = stocks.map((p) => p.holding.name || p.holding.symbol), some = names.slice(0, 4).join(', ') + (names.length > 4 ? ` and ${names.length - 4} more` : '');
      out.push({ title: `You own ${stocks.length} ${stocks.length === 1 ? 'company' : 'companies'} twice`, text: `${some}: once directly, and again inside ${listText(funds.map((p) => p.holding.symbol))}. When they move, both parts move.` });
    }
    const top = list[0];
    if (top) out.push({ title: `${top.holding.name || top.holding.symbol} is ${pct(top.weight)} of your money`, text: top.holding.kind === 'fund' ? 'It is a fund, so that share is spread over many companies.' : `It is a single company. In a usual month it alone moves your portfolio by about ${gbp(top.value * usualMove(top.vol, 30))}.` });
    const down = list.map((p) => ({ p, rise: riseToBreakEven(p.value, p.holding.cost_gbp) })).sort((a, b) => b.rise - a.rise)[0];
    if (down?.rise > 0.1) out.push({ title: `${down.p.holding.name || down.p.holding.symbol} needs a ${pct(down.rise)} rise to get back to what you paid`, text: `It is down ${pct(-down.p.gainPct)}. A fall takes a larger rise to undo, because the rise starts from less money.` });
    const dollars = list.filter((p) => p.holding.market === 'US').reduce((n, p) => n + p.weight, 0);
    if (dollars > 0.05) out.push({ title: `${pct(dollars)} of your money is in shares priced in dollars`, text: `If the pound gains 10% against the dollar, that part loses about ${gbpWhole(this.store.total() * dollars * (1 - 1 / 1.1))} in pounds, with no change in the shares. Funds with US companies feel it too.` });
    return out;
  });
}

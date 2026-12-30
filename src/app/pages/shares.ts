import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Feed } from '../core/feed';
import { ago, dayText } from '../core/format';
import { Store } from '../core/store';
import { talkedAbout } from '../core/talked';

@Component({
  selector: 'app-shares',
  imports: [RouterLink],
  template: `
    <section class="section wrap">
      <h1>{{ title() }}</h1>
      <p class="lede">Every share you follow, the busiest in the last 3 days first. The bar shows positive, neutral and negative headlines.</p>
      <form (submit)="add($event)"><label class="sr" for="w">Symbol of a share to follow</label><input id="w" class="box" name="symbol" placeholder="Symbol, like MSFT…" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" /><button class="btn main">Follow</button></form>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      <ul class="list">
        @for (s of rows(); track s.symbol) {
          <li>
            <a class="who" [routerLink]="['/stock', s.symbol]"><strong>{{ s.name }}</strong><span class="soft">{{ s.symbol }}</span></a>
            <div class="tone" role="img" [attr.aria-label]="s.count + ' stories, ' + s.up + ' positive, ' + s.down + ' negative'"><span class="num">{{ s.count }}</span><i aria-hidden="true">@if (s.up) { <b class="up" [style.flex]="s.up"></b> }@if (s.mid) { <b [style.flex]="s.mid"></b> }@if (s.down) { <b class="down" [style.flex]="s.down"></b> }</i></div>
            <p class="last">@if (s.last; as n) { <a [href]="n.url" target="_blank" rel="noopener">{{ n.title }}</a> <span class="soft">{{ n.source }}, {{ age(n.published_at) }}</span> } @else { <span class="soft wide">{{ s.fund ? 'A fund. The general news covers what moves it.' : 'No story in the last days.' }}</span> }
              @if (s.next; as e) { <span class="next">Next: {{ e.title }}, {{ day(e.day) }}</span> }</p>
            @if (!s.held) { <button type="button" class="btn plain" (click)="drop(s.symbol)" [attr.aria-label]="'Stop following ' + s.name">Remove</button> }
          </li>
        } @empty { <li class="soft">{{ store.loading() ? 'Loading…' : 'Nothing yet. Follow a share above, or pick one below.' }}</li> }
      </ul>
    </section>
    @if (talked().length) {
      <section class="section wrap">
        <h2>Coming up often, and not on your list</h2>
        <p class="lede">Shares with several stories in 3 days. Being mentioned is not a reason to buy.</p>
        <ul class="talk">
          @for (t of talked(); track t.symbol) {
            <li><div><h3><a [routerLink]="['/stock', t.symbol]">{{ t.name || t.symbol }}</a> <span class="soft">{{ t.count }} stories</span></h3><p class="small"><a [href]="t.latest.url" target="_blank" rel="noopener">{{ t.latest.title }}</a></p></div>
              <button type="button" class="btn" [disabled]="busy() === t.symbol" (click)="follow(t.symbol, t.name)" [attr.aria-label]="'Follow ' + (t.name || t.symbol)">Follow</button></li>
          }
        </ul>
      </section>
    }
    <section class="section wrap">
      <h2>Portfolio tools</h2>
      <p class="lede">For when you want the numbers: <a routerLink="/holdings">your holdings</a>, and <a routerLink="/outlook">how far they usually swing</a>.</p>
    </section>
  `,
  styles: `
    form { display: flex; gap: 10px; max-width: 460px; margin: 18px 0 8px; }
    .list { margin-top: 18px; }
    .list > li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 16px; padding: 15px 0; border-top: 1px solid var(--line); align-items: start; }
    .who { color: var(--ink); text-decoration: none; font-size: 19px; line-height: 1.3; }
    .who:hover strong { text-decoration: underline; }
    .who span { font-size: 16px; margin-left: 8px; }
    .tone { display: flex; align-items: center; gap: 10px; min-height: 26px; font-weight: 700; }
    .tone i { display: flex; gap: 2px; width: 74px; height: 7px; }
    .tone b { min-width: 0; border-radius: 4px; background: light-dark(#a9bbb8, #55706d); }
    .tone .up { background: var(--rise); } .tone .down { background: var(--fall); }
    .last { grid-column: 1 / -1; font-size: 16px; line-height: 1.4; max-width: 74ch; }
    .last a { color: var(--ink); text-decoration-color: var(--line); }
    .last .soft { white-space: nowrap; }   .last .wide { white-space: normal; } .last a + .soft { margin-left: 8px; }
    .last .next { display: block; font-size: 15px; font-weight: 600; margin-top: 3px; }
    .list .btn { grid-column: 1 / -1; min-height: 40px; justify-self: start; margin-left: -10px; }
    .talk { margin-top: 14px; }
    .talk li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 14px; align-items: center; padding: 13px 0; border-top: 1px solid var(--line); }
    .talk h3 .soft { font-weight: 500; margin-left: 6px; white-space: nowrap; } .talk a { color: var(--ink); text-decoration-color: var(--line); } .talk h3 a { text-decoration: none; }
  `,
})
export class Shares {
  protected readonly store = inject(Store);
  protected readonly feed = inject(Feed);
  protected readonly busy = signal('');
  protected readonly error = signal('');
  protected readonly age = ago;
  protected readonly day = (iso: string) => dayText(iso).replace(/^\w+,? /, '');

  protected readonly rows = computed(() => {
    const news = this.feed.items().filter((n) => n.kind !== 'Opinion'), recent = Date.now() - 3 * 86_400_000;
    const held = this.store.holdings().map((h) => ({ symbol: h.symbol, name: h.name, fund: h.kind === 'fund', held: true })), have = new Set(held.map((h) => h.symbol));
    return [...held, ...this.store.watchlist().filter((w) => !have.has(w.symbol)).map((w) => ({ symbol: w.symbol, name: w.name, fund: false, held: false }))].map((s) => {
      const all = news.filter((n) => n.symbols.includes(s.symbol)), list = all.filter((n) => Date.parse(n.published_at) > recent), up = list.filter((n) => n.tone === 'Positive').length, down = list.filter((n) => n.tone === 'Negative').length;
      return { ...s, name: s.name || all.find((n) => n.names[s.symbol])?.names[s.symbol] || s.symbol, count: list.length, up, down, mid: list.length ? list.length - up - down : 1, last: all[0] ?? null, next: this.store.events().find((e) => e.symbol === s.symbol) ?? null };
    }).sort((a, b) => b.count - a.count || +a.fund - +b.fund || a.name.localeCompare(b.name));
  });
  protected readonly title = computed(() => {
    const top = this.rows()[0];
    return top?.count ? `${top.name} is your busiest share` : 'Shares you follow';
  });
  protected readonly talked = computed(() => talkedAbout(this.feed.items(), this.store.followed()));

  protected add(e: Event): Promise<void> | void {
    e.preventDefault();
    const box = (e.target as HTMLFormElement).elements.namedItem('symbol') as HTMLInputElement, symbol = box.value.trim().toUpperCase();
    if (!/^[A-Z0-9.\-]{1,12}$/.test(symbol)) { this.error.set('Enter the symbol of a share, like MSFT.'); box.focus(); return; }
    box.value = '';
    return this.follow(symbol, '');
  }
  protected async follow(symbol: string, name: string): Promise<void> {
    this.busy.set(symbol);
    this.error.set('');
    try { await this.store.watch({ symbol, name }); } catch { this.error.set(`${symbol} wasn’t saved. Try again.`); }
    this.busy.set('');
  }
  protected async drop(symbol: string): Promise<void> {
    this.error.set('');
    try { await this.store.unwatch(symbol); } catch { this.error.set(`${symbol} is still on your list. Try again.`); }
  }
}

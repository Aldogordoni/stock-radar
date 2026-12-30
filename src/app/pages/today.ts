import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Feed } from '../core/feed';
import { ago, isoDay, safeUrl, stampText } from '../core/format';
import { LookOut } from '../core/models';
import { Store } from '../core/store';
import { CoverList } from '../ui/cover-list';
import { EventList } from '../ui/event-list';
import { Way } from '../ui/way';

const PAGE = 10, HOUR = 3_600_000;
const count = new Intl.NumberFormat('en-GB');

@Component({
  selector: 'app-today',
  imports: [RouterLink, EventList, CoverList, Way],
  template: `
    <section class="top">
      <div class="wrap">
        @if (body(); as a) {
          <h1>{{ a.headline }}</h1>
          <p class="say">{{ a.intro }}</p>
          <p class="by">Written by Claude, {{ written() }}, from about {{ whole(a.stories) }} stories by {{ a.sources }} outlets.@if (since()) { <a routerLink="/live">{{ whole(since()) }} {{ since() === 1 ? 'story has' : 'stories have' }} come in since</a> }</p>
        } @else {
          <h1>{{ feed.problem() ? 'The news didn’t load' : feed.loaded() || feed.front() ? 'What the outlets are covering' : 'Loading the news…' }}</h1>
          <p class="say">{{ feed.problem() }}</p>
        }
      </div>
    </section>

    @if (store.ringing().length) {
      <section class="wrap ring" role="status">
        @for (a of store.ringing(); track a.id) { <p><a class="sym" [routerLink]="['/stock', a.symbol]">{{ a.symbol }}</a> is {{ a.direction }} the price you set.</p> }
      </section>
    }

    <div class="wrap body">
      <section class="fresh">
        <h2>Just in</h2>
        <ol class="just">@for (n of newest(); track n.id) { <li><a [href]="n.url" target="_blank" rel="noopener">{{ n.title }}</a><span>{{ n.source }}, {{ n.age }}</span></li> }</ol>
        <a class="all" routerLink="/live">All stories, live</a>
        @if (body()) {
          <nav class="jump" aria-label="On this page"><button type="button" (click)="jump('look')">Stocks to look out for</button><button type="button" (click)="jump('sectors')">Sectors</button><button type="button" (click)="jump('now')">Right now</button></nav>
        }
      </section>
      <div class="main" [class.old]="old()">
        @if (body(); as a) {
          <section class="told">
            <div class="head">
              <h2>What happened, and why it matters</h2>
              @if (store.followed().size) {
                <div class="pick" role="group" aria-label="Which events">
                  <button type="button" [attr.aria-pressed]="!only()" (click)="only.set(false)">All</button>
                  <button type="button" [attr.aria-pressed]="only()" (click)="only.set(true)">My shares</button>
                </div>
              }
            </div>
            @if (events().length) { <app-event-list [events]="events()" /> } @else { <p class="soft none">None of today’s big events touches a share you follow.</p> }
          </section>
        }
        @if (covered().length) {
          <section class="now" id="now">
            <h2>{{ body() ? 'Also being covered right now' : 'Being covered right now' }}</h2>
            <p class="soft small">Sorted by how many outlets write about it and how fresh it is. Renews by itself every 10 minutes.</p>
            <app-cover-list class="gap" [items]="covered()" />
            @if (more()) { <p class="gap"><button type="button" class="btn" (click)="many.set(many() + page)">Show more</button></p> }
          </section>
        }
      </div>

      <aside>
        @if (body(); as a) {
          <section id="look">
            <h2>Stocks to look out for</h2>
            <p class="soft small">In the news for a reason worth knowing. Not a tip to buy.</p>
            <ul class="look">
              @for (l of look(); track l.symbol) {
                <li>
                  <div>
                    <h3><app-way [way]="l.way" /> <a [routerLink]="['/stock', l.symbol]">{{ l.name }}</a></h3>
                    <p class="small">{{ l.why }}.</p>
                    <p class="small soft">{{ l.sector }}@if (l.kind === 'Rumour') {, <b class="rumour">rumour</b>}@if (l.link) {, <a [href]="l.link" target="_blank" rel="noopener">{{ l.source }}</a> }</p>
                  </div>
                  @if (store.mode() !== 'visitor') { <button type="button" class="btn" [disabled]="l.mine || busy() === l.symbol" (click)="watch(l)" [attr.aria-label]="(l.mine ? 'Following ' : 'Follow ') + l.name">{{ l.mine ? 'Following' : 'Follow' }}</button> }
                </li>
              }
            </ul>
            @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
          </section>
          <section id="sectors">
            <h2>Sector by sector</h2>
            <ul class="sectors">@for (s of a.sectors; track s.name) { <li><h3><app-way [way]="s.way" /> {{ s.name }}</h3><p class="small">{{ s.note }}</p></li> }</ul>
          </section>
        }
      </aside>
    </div>
  `,
  styles: `
    .top { background: var(--deep); color: var(--on-deep); padding-block: clamp(20px, 4vw, 44px) clamp(20px, 3vw, 32px); }
    .top :focus-visible { outline-color: var(--pin); }
    h1 { font-size: clamp(28px, 4.3vw, 46px); max-width: 24ch; }
    .say { font-size: clamp(17px, 1.6vw, 20px); color: var(--on-deep-soft); max-width: 64ch; margin-top: 12px; }
    .by { font-size: 15px; color: var(--on-deep-soft); margin-top: 14px; }
    .by a { color: var(--on-deep); font-weight: 600; margin-left: 5px; }
    .ring { padding-top: 20px; display: grid; gap: 8px; }
    .body { padding-block: 26px 60px; display: grid; gap: 40px 56px; grid-template-columns: minmax(0, 1fr); }
    .main { display: flex; flex-direction: column; gap: 40px; }
    .old .told { order: 2; }
    .head { margin-bottom: 10px; }
    .pick { display: flex; background: var(--well); padding: 4px; border-radius: 999px; }
    .pick button { border: 0; background: none; font-weight: 600; font-size: 16px; min-height: 40px; padding: 0 18px; border-radius: 999px; }
    .pick button[aria-pressed='true'] { background: var(--ink); color: var(--paper); }
    .gap { display: block; margin-top: 14px; }
    .none { padding: 20px 0; }
    aside { display: grid; gap: 40px; align-content: start; }
    aside h2, .fresh h2 { font-size: 22px; }
    .jump { display: flex; gap: 8px; overflow-x: auto; margin: 6px -20px 0; padding: 3px 20px; scrollbar-width: none; }
    .jump button { flex: none; min-height: 40px; padding: 0 15px; border-radius: 999px; border: 1.5px solid var(--line); background: none; font-size: 16px; font-weight: 600; }
    .just { margin-top: 8px; }
    .just li { padding: 11px 0; border-top: 1px solid var(--line); line-height: 1.35; font-size: 16px; }
    .just a { color: var(--ink); font-weight: 600; text-decoration: none; }
    .just a:hover { text-decoration: underline; }
    .just span { display: block; color: var(--soft); font-size: 15px; margin-top: 3px; }
    .all { display: inline-flex; align-items: center; min-height: 44px; font-weight: 600; }
    .look { margin-top: 10px; }
    .look li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 13px 0; border-top: 1px solid var(--line); }
    .look .btn { min-height: 40px; padding: 0 15px; font-size: 16px; }
    .look h3 a { color: var(--ink); }
    aside h3 app-way { margin-right: 4px; vertical-align: -1px; }
    .rumour { color: light-dark(#990f3d, #ff9dba); }
    .sectors { margin-top: 10px; }
    .sectors li { padding: 11px 0; border-top: 1px solid var(--line); }
    @media (max-width: 999px) { .just li:nth-child(n + 4) { display: none; } .body { gap: 30px; } }
    @media (min-width: 1000px) {
      .body { grid-template-columns: minmax(0, 1fr) 320px; grid-template-rows: auto 1fr; }
      .main { grid-area: 1 / 1 / 3 / 2; }
      .fresh { grid-area: 1 / 2; } aside { grid-area: 2 / 2; } .jump { display: none; }
    }
  `,
})
export class Today {
  protected readonly store = inject(Store);
  protected readonly feed = inject(Feed);
  protected readonly only = signal(false);
  protected readonly many = signal(PAGE);
  protected readonly page = PAGE;
  protected readonly busy = signal('');
  protected readonly error = signal('');
  protected readonly whole = (n: number) => count.format(n);

  protected readonly body = computed(() => this.feed.analysis()?.body ?? null);
  /** An analysis from yesterday goes under what is being covered now */
  protected readonly old = computed(() => Date.now() - Date.parse(this.feed.analysis()?.at ?? '') > 16 * HOUR);
  protected readonly written = computed(() => {
    const at = this.feed.analysis()!.at, day = isoDay(new Date(at)), time = new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    return day === isoDay(new Date()) ? `today at ${time}` : day === isoDay(new Date(Date.now() - 24 * HOUR)) ? `yesterday at ${time}` : stampText(at);
  });
  protected readonly since = computed(() => {
    const at = Date.parse(this.feed.analysis()?.at ?? '');
    return this.feed.limited() ? 0 : [...this.feed.items(), ...this.feed.waiting()].filter((n) => n.kind !== 'Opinion' && Date.parse(n.published_at) > at).length;
  });
  protected readonly events = computed(() => (this.body()?.events ?? []).filter((e) => !this.only() || e.effects.some((x) => x.symbol && this.store.followed().has(x.symbol))));
  private readonly chosen = computed(() => this.feed.covered().filter((c) => !this.only() || c.symbols.some((s) => this.store.followed().has(s))));
  protected readonly covered = computed(() => this.chosen().slice(0, this.many()));
  protected readonly more = computed(() => this.chosen().length > this.many());
  protected readonly newest = computed(() => this.feed.items().filter((n) => n.kind !== 'Opinion').slice(0, 7).map((n) => ({ ...n, age: ago(n.published_at) })));
  protected readonly look = computed(() => (this.body()?.look_out ?? []).map((l) => ({ ...l, link: safeUrl(l.url), mine: this.store.followed().has(l.symbol) })));

  protected jump(id: string): void {
    document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  protected async watch(l: LookOut): Promise<void> {
    this.busy.set(l.symbol);
    this.error.set('');
    try { await this.store.watch({ symbol: l.symbol, name: l.name }); } catch { this.error.set(`${l.name} wasn’t saved. Try again.`); }
    this.busy.set('');
  }
}

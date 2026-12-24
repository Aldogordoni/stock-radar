import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Feed } from '../core/feed';
import { dayText, gbp, gbpWhole, pctChange, safeUrl, stampText } from '../core/format';
import { NewsItem } from '../core/models';
import { Store } from '../core/store';
import { talkedAbout } from '../core/talked';
import { StoryList } from '../ui/story-list';

type Tab = 'mine' | 'market' | 'radar' | 'saved';
const PAGE = 30, OPINION = 'stock-radar-opinion';

@Component({
  selector: 'app-news',
  imports: [RouterLink, StoryList],
  template: `
    <section class="top">
      <div class="wrap">
        <div class="line">
          <h1>{{ title() }}</h1>
          @if (!feed.isSample()) {
            <button type="button" class="again" [disabled]="feed.busy()" (click)="feed.collect()" [attr.aria-label]="feed.busy() ? 'Checking for news' : 'Check for news now'">
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" [class.turn]="feed.busy()"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 3v4.5h-4.5" /></svg><span>{{ feed.busy() ? 'Checking…' : 'Check now' }}</span>
            </button>
          }
        </div>
        <p class="say">
          @if (feed.isSample()) { Sample stories from 22 and 23 December. }
          @if (next(); as e) { <a routerLink="/dates">Next: {{ e.title }}, {{ day(e.day) }}</a> }
        </p>
        @if (shares().length) {
          <div class="strip" role="group" aria-label="Show one share">
            @for (s of shares(); track s.symbol) {
              <button type="button" [attr.aria-pressed]="share() === s.symbol" (click)="pick(s.symbol)" [attr.aria-label]="s.label">
                <strong>{{ s.symbol }}</strong>
                <span class="num">{{ s.count }}</span>
                <i class="bar" aria-hidden="true">@if (s.up) { <b class="up" [style.flex]="s.up"></b> }@if (s.mid) { <b class="mid" [style.flex]="s.mid"></b> }@if (s.down) { <b class="down" [style.flex]="s.down"></b> }</i>
              </button>
            }
          </div>
          <p class="hint">Stories in the last 3 days, with <span class="up">positive</span> and <span class="down">negative</span> headlines. Pick a share to see only its news.</p>
        }
      </div>
    </section>

    @if (store.ringing().length) {
      <section class="wrap ring" role="status">
        @for (a of store.ringing(); track a.id) { <p><a class="sym" [routerLink]="['/stock', a.symbol]">{{ a.symbol }}</a> is {{ a.direction }} {{ exact(a.price_gbp) }}, the price you set.</p> }
      </section>
    }

    <div class="wrap body">
      <div>
        <div class="bar-row">
          <div class="tabs" role="group" aria-label="Which news">
            @for (t of tabs; track t.id) { <button type="button" [attr.aria-pressed]="tab() === t.id && !share()" (click)="open(t.id)">{{ t.name }}</button> }
          </div>
          @if (tab() !== 'radar' || share()) {
            <button type="button" class="more" aria-controls="tools" [attr.aria-expanded]="tools()" [class.on]="!!find() || !!topic() || opinion()" (click)="tools.set(!tools())" aria-label="Search and filter">
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4" /></svg>
            </button>
          }
        </div>
        @if (share()) { <p class="only">Only {{ share() }} <button type="button" (click)="share.set('')">Show all my shares</button></p> }

        @if (tab() !== 'radar' || share()) {
          <div class="tools" id="tools" [class.open]="tools()">
            <label class="sr" for="find">Search headlines</label>
            <input id="find" class="box" type="search" placeholder="Search…" autocomplete="off" [value]="find()" (input)="find.set($any($event.target).value); many.set(page)" />
            <label class="sr" for="topic">Topic</label>
            <select id="topic" class="box" [value]="topic()" (change)="topic.set($any($event.target).value); many.set(page)">
              <option value="">All topics</option>
              @for (t of topics(); track t) { <option [value]="t" [selected]="t === topic()">{{ t }}</option> }
            </select>
            @if (tab() !== 'saved' || share()) {
              <label class="check"><input type="checkbox" [checked]="opinion()" (change)="showOpinion($any($event.target).checked)" /> Opinion pieces too</label>
            }
          </div>
        }

        @if (feed.waiting().length) {
          <p class="more-new"><button type="button" class="btn main" (click)="feed.show()">Show {{ feed.waiting().length }} new {{ feed.waiting().length === 1 ? 'story' : 'stories' }}</button></p>
        }
        @if (feed.problem()) { <p class="error" role="alert">{{ feed.problem() }}</p> }

        @if (tab() === 'radar' && !share()) {
          <h2>Being talked about</h2>
          <p class="soft small">Shares you don’t follow that keep coming up next to yours or in the market news. A mention is not a tip.</p>
          <ul class="talk">
            @for (t of talked(); track t.symbol) {
              <li>
                <div><h3>{{ t.name || t.symbol }} <span class="soft">{{ t.name ? t.symbol : '' }}</span></h3>
                  <p class="small soft">{{ t.count }} stories in 3 days. Latest: <a [href]="t.latest.url" target="_blank" rel="noopener">{{ t.latest.title }}</a></p></div>
                <button type="button" class="btn" [disabled]="busy() === t.symbol" (click)="watch(t.symbol, t.name)" [attr.aria-label]="'Watch ' + (t.name || t.symbol)">Watch</button>
              </li>
            } @empty { <li class="soft none">{{ feed.loaded() ? 'No share comes up more than once right now.' : 'Loading…' }}</li> }
          </ul>
          @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
          <h2 class="gap">Rumours</h2>
          <p class="soft small">Reports that no company has confirmed. Many turn out wrong.</p>
          @if (rumours().length) { <app-story-list class="under" [items]="rumours()" [days]="false" /> } @else { <p class="soft none">No rumours in the feed right now.</p> }
          @if (picks().length) {
            <h2 class="gap">Picked out by Claude, {{ picked() }}</h2>
            <ul class="talk">
              @for (r of picks(); track r.symbol) {
                <li><div><h3>{{ r.name }} <span class="soft">{{ r.symbol }}</span></h3>
                  <p class="small soft">{{ r.theme }}, {{ r.kind.toLowerCase() }}. @if (r.link) { <a [href]="r.link" target="_blank" rel="noopener">{{ r.title }}</a> } @else { {{ r.title }} }</p></div>
                  <button type="button" class="btn" [disabled]="busy() === r.symbol || followed().has(r.symbol)" (click)="watch(r.symbol, r.name)" [attr.aria-label]="'Watch ' + r.name">{{ followed().has(r.symbol) ? 'Watching' : 'Watch' }}</button></li>
              }
            </ul>
          }
        } @else if (list().length) {
          <app-story-list [items]="shown()" [lead]="!share() && !find() && !topic() && tab() !== 'saved'" />
          @if (list().length > many()) { <p class="gap"><button type="button" class="btn" (click)="many.set(many() + page)">Show more</button></p> }
          @if (hidden()) { <p class="soft small gap">{{ hidden() }} opinion {{ hidden() === 1 ? 'piece is' : 'pieces are' }} hidden.</p> }
        } @else {
          <p class="soft none">{{ nothing() }}</p>
        }
      </div>

      <aside>
        @if (store.positions().length) {
          <h2>{{ money(store.total()) }}</h2>
          <p class="soft small num">{{ percent(store.gain() / (store.cost() || 1)) }} since you bought. <a routerLink="/outlook">See the outlook</a></p>
        }
        <h2>Next dates</h2>
        <ul class="next">@for (e of soon(); track e.id) { <li><strong class="num">{{ day(e.day) }}</strong><span>{{ e.title }}</span></li> }</ul>
        <h2>Being talked about</h2>
        <ul class="next">@for (t of talked().slice(0, 5); track t.symbol) { <li><strong>{{ t.symbol }}</strong><span>{{ t.name || t.latest.title }}, {{ t.count }} stories</span></li> } @empty { <li class="soft">Nothing yet.</li> }</ul>
      </aside>
    </div>
  `,
  styles: `
    .top { background: var(--deep); color: var(--on-deep); padding-block: clamp(12px, 3vw, 36px) 12px; }
    .top :focus-visible { outline-color: var(--pin); }
    .line { display: flex; align-items: center; justify-content: space-between; gap: 10px 24px; }
    h1 { font-size: clamp(28px, 4.4vw, 44px); }
    .again { flex: none; display: flex; align-items: center; justify-content: center; gap: 8px; border: 1.5px solid #ffffff59; background: none; color: inherit; border-radius: 999px; min-width: 44px; height: 44px; font-weight: 600; font-size: 16px; }
    .again span { display: none; }
    svg { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .turn { animation: turn 1s linear infinite; }
    @keyframes turn { to { transform: rotate(360deg); } }
    .again:hover { background: #ffffff1a; }
    .again:disabled { opacity: 0.6; }
    .say { color: var(--on-deep-soft); margin-top: 4px; font-size: 16px; min-height: 24px; }
    .say a { color: var(--on-deep); font-weight: 600; }
    .strip { display: flex; gap: 8px; overflow-x: auto; margin: 10px -20px 0; padding: 4px 20px 6px; scrollbar-width: none; scroll-snap-type: x proximity; scroll-padding-left: 20px; }
    .strip::-webkit-scrollbar { display: none; }
    .strip button { flex: none; min-width: 84px; min-height: 52px; display: grid; grid-template-columns: 1fr auto; gap: 7px 8px; align-content: center; padding: 8px 12px; border: 0; border-radius: 10px; background: #ffffff14; color: var(--on-deep); text-align: left; font-size: 16px; scroll-snap-align: start; }
    .strip button:hover { background: #ffffff24; }
    .strip button[aria-pressed='true'] { background: var(--on-deep); color: #08393e; }
    .strip .num { opacity: 0.8; }
    .bar { grid-column: 1 / -1; display: flex; gap: 2px; height: 5px; }
    .bar b { min-width: 0; border-radius: 3px; background: #7ea3a2; }
    .bar .up { background: #5fcb7e; }
    .bar .down { background: #ff8a75; }
    .hint { display: none; font-size: 14px; color: var(--on-deep-soft); margin-top: 6px; }
    .hint .up { color: #7bdc97; font-weight: 600; } .hint .down { color: #ff9c8a; font-weight: 600; }
    .ring { padding-top: 20px; display: grid; gap: 8px; }
    .body { padding-block: 14px 56px; display: grid; gap: 40px 64px; grid-template-columns: minmax(0, 1fr); }
    .bar-row { display: flex; align-items: center; gap: 6px; }
    .more { flex: none; width: 44px; height: 44px; margin-right: -8px; border: 0; border-radius: 50%; background: none; display: grid; place-items: center; }
    .more:hover, .more[aria-expanded='true'] { background: var(--well); }
    .more.on { color: var(--sea); }
    .only { margin-top: 12px; font-weight: 600; }
    .only button { border: 0; background: none; color: var(--sea); text-decoration: underline; text-underline-offset: 3px; min-height: 44px; padding: 0 6px; }
    .tabs { flex: 1; display: flex; gap: 2px; background: var(--well); padding: 4px; border-radius: 999px; }
    .tabs button { flex: 1 0 auto; border: 0; background: none; font-weight: 600; font-size: 16px; min-height: 44px; padding: 0 8px; border-radius: 999px; white-space: nowrap; }
    .tabs button[aria-pressed='true'] { background: var(--ink); color: var(--paper); }
    .tools { display: none; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 12px; }
    .tools.open { display: grid; }
    .tools .box { min-height: 46px; }
    .check { display: flex; align-items: center; gap: 10px; min-height: 44px; font-size: 16px; grid-column: 1 / -1; width: fit-content; }
    .check input { width: 22px; height: 22px; accent-color: #0b6f79; margin: 0; }
    .more-new { display: flex; justify-content: center; position: sticky; top: 72px; z-index: 5; margin-top: 12px; }
    .error { margin-top: 14px; }
    h2 { margin: 26px 0 4px; }
    .gap { margin-top: 30px; }
    .none { padding: 24px 0; }
    .under { margin-top: 10px; }
    .talk { margin-top: 12px; }
    .talk li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 14px; align-items: center; padding: 13px 0; border-top: 1px solid var(--line); }
    .talk li.none { display: block; }
    .talk h3 .soft { font-weight: 500; }
    aside { display: none; }
    .next li { display: grid; grid-template-columns: 92px 1fr; gap: 12px; padding: 9px 0; border-top: 1px solid var(--line); font-size: 16px; line-height: 1.4; }
    @media (min-width: 700px) { .tools { display: grid; grid-template-columns: minmax(0, 1fr) 210px auto; } .more { display: none; } .check { grid-column: auto; } .tabs { flex: none; } .tabs button { padding: 0 20px; } .hint { display: block; } .again { padding: 0 18px; } .again span { display: inline; } }
    @media (min-width: 1000px) {
      .body { grid-template-columns: minmax(0, 1fr) 320px; }
      aside { display: block; } aside h2 { font-size: 20px; margin: 30px 0 6px; } aside h2:first-child { margin-top: 4px; font-size: 28px; }
      .strip { flex-wrap: wrap; overflow: visible; }
    }
  `,
})
export class News {
  protected readonly store = inject(Store);
  protected readonly feed = inject(Feed);
  protected readonly tabs: { id: Tab; name: string }[] = [{ id: 'mine', name: 'My shares' }, { id: 'market', name: 'Market' }, { id: 'radar', name: 'Radar' }, { id: 'saved', name: 'Saved' }];
  protected readonly page = PAGE;
  protected readonly tab = signal<Tab>('mine');
  protected readonly share = signal('');
  protected readonly find = signal('');
  protected readonly topic = signal('');
  protected readonly many = signal(PAGE);
  protected readonly tools = signal(false);
  protected readonly opinion = signal((() => { try { return localStorage.getItem(OPINION) === 'yes'; } catch { return false; } })());
  protected readonly busy = signal('');
  protected readonly error = signal('');
  protected readonly exact = gbp;
  protected readonly money = gbpWhole;
  protected readonly percent = pctChange;
  protected readonly day = (iso: string) => dayText(iso).replace(/^\w+,? /, '');

  protected readonly followed = computed(() => new Set([...this.store.holdings(), ...this.store.watchlist()].map((x) => x.symbol)));
  private readonly mine = computed(() => this.feed.items().filter((n) => n.symbols.some((s) => this.followed().has(s))));
  private readonly fresh = computed(() => this.mine().filter((n) => n.kind !== 'Opinion' && this.feed.isNew(n)).length);
  protected readonly title = computed(() => (this.fresh() ? `${this.fresh()} new ${this.fresh() === 1 ? 'story' : 'stories'}` : 'News on your shares'));
  protected readonly next = computed(() => this.store.mine().find((e) => e.symbol) ?? null);
  protected readonly soon = computed(() => this.store.mine().filter((e) => e.kind !== 'market').slice(0, 4));

  /** One button for each share, the busiest first. Opinion pieces don't count */
  protected readonly shares = computed(() => {
    const names = new Map([...this.store.watchlist(), ...this.store.holdings()].map((x) => [x.symbol, x.name || x.symbol]));
    const recent = this.mine().filter((n) => n.kind !== 'Opinion' && Date.now() - Date.parse(n.published_at) < 3 * 86_400_000);
    const funds = new Set(this.store.holdings().filter((h) => h.kind === 'fund').map((h) => h.symbol));
    return [...names].filter(([s]) => !funds.has(s)).map(([symbol, name]) => {
      const list = recent.filter((n) => n.symbols.includes(symbol)), up = list.filter((n) => n.tone === 'Positive').length, down = list.filter((n) => n.tone === 'Negative').length;
      return { symbol, count: list.length, up, down, mid: list.length ? list.length - up - down : 1, label: `${name}: ${list.length} ${list.length === 1 ? 'story' : 'stories'}, ${up} positive, ${down} negative` };
    }).sort((a, b) => b.count - a.count || a.symbol.localeCompare(b.symbol));
  });

  private readonly base = computed<NewsItem[]>(() => {
    if (this.share()) return this.feed.items().filter((n) => n.symbols.includes(this.share()));
    if (this.tab() === 'saved') {
      const known = new Map(this.feed.items().map((n) => [n.id, n]));
      return this.feed.saved().map((s) => known.get(s.news_id) ?? { id: s.news_id, title: s.title, url: s.url, source: s.source, published_at: s.published_at, symbols: [], names: {}, topics: [], kind: 'News' as const, tone: 'Neutral' as const, general: true, added_at: s.published_at })
        .filter((n) => safeUrl(n.url)).sort((a, b) => (a.published_at < b.published_at ? 1 : -1));
    }
    return this.tab() === 'market' ? this.feed.items().filter((n) => n.general) : this.mine();
  });
  protected readonly topics = computed(() => [...new Set(this.base().flatMap((n) => n.topics))].sort());
  private readonly matching = computed(() => {
    const words = this.find().toLowerCase().split(/\s+/).filter(Boolean);
    return this.base().filter((n) => (!this.topic() || n.topics.includes(this.topic())) && words.every((w) => `${n.title} ${n.source} ${n.symbols.join(' ')}`.toLowerCase().includes(w)));
  });
  private readonly all = computed(() => this.opinion() || (this.tab() === 'saved' && !this.share()));
  protected readonly list = computed(() => (this.all() ? this.matching() : this.matching().filter((n) => n.kind !== 'Opinion')));
  protected readonly hidden = computed(() => this.matching().length - this.list().length);
  protected readonly shown = computed(() => this.list().slice(0, this.many()));
  protected readonly nothing = computed(() => {
    if (!this.feed.loaded()) return 'Loading the news…';
    if (this.find() || this.topic()) return 'No headline matches. Clear the search or choose another topic.';
    if (this.tab() === 'saved' && !this.share()) return 'Nothing saved yet. Tap the bookmark beside a story to keep it here.';
    if (this.hidden()) return `Only opinion pieces right now (${this.hidden()}). Tick “Opinion pieces too” to see them.`;
    return this.followed().size ? 'No stories right now. New ones show up here by themselves.' : 'Add your holdings, and their news shows up here.';
  });

  protected readonly talked = computed(() => talkedAbout(this.feed.items(), this.followed()));
  protected readonly rumours = computed(() => this.feed.items().filter((n) => n.kind === 'Rumour').slice(0, 15));
  protected readonly picked = computed(() => stampText(this.store.scans()[0]?.at ?? Date.now()).split(',')[0]);
  protected readonly picks = computed(() => {
    const held = new Set(this.store.holdings().map((h) => h.symbol));
    return (this.store.scans()[0]?.radar ?? []).filter((r) => !held.has(r.symbol)).slice(0, 6).map((r) => ({ ...r, link: safeUrl(r.url) }));
  });

  protected open(t: Tab): void {
    this.tab.set(t);
    this.share.set('');
    this.topic.set('');
    this.find.set('');
    this.many.set(PAGE);
  }
  protected pick(symbol: string): void {
    this.share.update((s) => (s === symbol ? '' : symbol));
    this.topic.set('');
    this.many.set(PAGE);
  }
  protected showOpinion(on: boolean): void {
    this.opinion.set(on);
    try { localStorage.setItem(OPINION, on ? 'yes' : 'no'); } catch { /* it holds for this visit */ }
  }
  protected async watch(symbol: string, name: string): Promise<void> {
    this.busy.set(symbol);
    this.error.set('');
    try { await this.store.watch({ symbol, name }); } catch { this.error.set(`${symbol} wasn’t saved. Try again.`); }
    this.busy.set('');
  }
}

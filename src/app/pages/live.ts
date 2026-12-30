import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Feed } from '../core/feed';
import { ago, safeUrl } from '../core/format';
import { NewsItem } from '../core/models';
import { Store } from '../core/store';
import { StoryList } from '../ui/story-list';

type Tab = 'all' | 'mine' | 'rumours' | 'saved';
const PAGE = 40, OPINION = 'stock-radar-opinion', DAY = 86_400_000;
const count = new Intl.NumberFormat('en-GB');

@Component({
  selector: 'app-live',
  imports: [RouterLink, StoryList],
  template: `
    <section class="top">
      <div class="wrap">
        <div class="line">
          <h1>{{ title() }}</h1>
          @if (!feed.limited()) {
            <button type="button" class="again" [disabled]="feed.busy()" (click)="feed.collect()" [attr.aria-label]="feed.busy() ? 'Checking for news' : 'Check for news now'">
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" [class.turn]="feed.busy()"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 3v4.5h-4.5" /></svg><span>{{ feed.busy() ? 'Checking…' : 'Check now' }}</span>
            </button>
          }
        </div>
        <p class="say">{{ newest() }}@if (feed.limited()) { <a routerLink="/sign-in">Sign in</a> for the full feed and the last 45 days. }</p>
      </div>
    </section>

    <div class="wrap body">
      @if (!feed.limited()) {
        <div class="tabs" role="group" aria-label="Which news">
          @for (t of tabs; track t.id) { <button type="button" [attr.aria-pressed]="tab() === t.id" (click)="open(t.id)">{{ t.name }}</button> }
        </div>
      }
      <div class="chips" role="group" aria-label="Topic">
        <button type="button" [attr.aria-pressed]="!topic()" (click)="topic.set('')">All topics</button>
        @for (t of topics(); track t.name) { <button type="button" [attr.aria-pressed]="topic() === t.name" (click)="topic.set(topic() === t.name ? '' : t.name)">{{ t.name }} <span class="num">{{ t.count }}</span></button> }
      </div>
      <div class="tools">
        <label class="sr" for="find">Search headlines, companies and outlets</label>
        <input id="find" class="box" type="search" placeholder="Search headlines…" autocomplete="off" [value]="find()" (input)="find.set($any($event.target).value)" />
        @if (tab() !== 'saved') { <label class="check"><input type="checkbox" [checked]="opinion()" (change)="showOpinion($any($event.target).checked)" /> Opinion pieces too</label> }
      </div>

      @if (feed.waiting().length) {
        <p class="more-new"><button type="button" class="btn main" (click)="feed.show()">Show {{ feed.waiting().length }} new {{ feed.waiting().length === 1 ? 'story' : 'stories' }}</button></p>
      }
      @if (feed.problem()) { <p class="error" role="alert">{{ feed.problem() }}</p> }
      @if (tab() === 'rumours') { <p class="soft small">Reports that no company has confirmed. Many turn out wrong.</p> }
      @if (list().length) {
        <app-story-list [items]="shown()" [keep]="!feed.limited()" />
        @if (list().length > many()) { <p class="gap"><button type="button" class="btn" (click)="many.set(many() + page)">Show more</button></p> }
        @else if (!feed.limited() && !feed.end() && tab() !== 'saved') { <p class="gap"><button type="button" class="btn" [disabled]="feed.busy()" (click)="feed.older()">{{ feed.busy() ? 'Loading…' : 'Load older stories' }}</button></p> }
        @if (hidden()) { <p class="soft small gap">{{ whole(hidden()) }} opinion {{ hidden() === 1 ? 'piece is' : 'pieces are' }} hidden.</p> }
      } @else { <p class="soft none">{{ nothing() }}</p> }
    </div>
  `,
  styles: `
    .top { background: var(--deep); color: var(--on-deep); padding-block: clamp(14px, 3vw, 32px) 16px; }
    .top :focus-visible { outline-color: var(--pin); }
    .line { display: flex; align-items: center; justify-content: space-between; gap: 10px 24px; }
    h1 { font-size: clamp(27px, 4vw, 42px); }
    .again { flex: none; display: flex; align-items: center; justify-content: center; gap: 8px; border: 1.5px solid #ffffff59; background: none; color: inherit; border-radius: 999px; min-width: 44px; height: 44px; font-weight: 600; font-size: 16px; }
    .again span { display: none; }
    .again:hover { background: #ffffff1a; }
    .again:disabled { opacity: 0.6; }
    svg { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .turn { animation: turn 1s linear infinite; }
    @keyframes turn { to { transform: rotate(360deg); } }
    .say { color: var(--on-deep-soft); margin-top: 4px; font-size: 16px; min-height: 24px; }
    .say a { color: var(--on-deep); font-weight: 600; }
    .body { padding-block: 16px 56px; max-width: 900px; margin-inline: auto; }
    .tabs { display: flex; gap: 2px; background: var(--well); padding: 4px; border-radius: 999px; }
    .tabs button { flex: 1 0 auto; border: 0; background: none; font-weight: 600; font-size: 16px; min-height: 44px; padding: 0 8px; border-radius: 999px; white-space: nowrap; }
    .tabs button[aria-pressed='true'] { background: var(--ink); color: var(--paper); }
    .chips { display: flex; gap: 8px; overflow-x: auto; margin: 10px -20px 0; padding: 4px 20px 6px; scrollbar-width: none; }
    .chips::-webkit-scrollbar { display: none; }
    .chips button { flex: none; min-height: 40px; padding: 0 14px; border-radius: 999px; border: 1.5px solid var(--line); background: none; font-size: 16px; font-weight: 600; }
    .chips button span { color: var(--soft); font-weight: 500; }
    .chips button[aria-pressed='true'] { background: var(--well); border-color: var(--sea); }
    .tools { display: grid; gap: 4px 18px; margin-top: 8px; align-items: center; }
    .tools .box { min-height: 46px; }
    .check { display: flex; align-items: center; gap: 10px; min-height: 44px; font-size: 16px; width: fit-content; }
    .check input { width: 22px; height: 22px; accent-color: #0b6f79; margin: 0; }
    .more-new { display: flex; justify-content: center; position: sticky; top: 72px; z-index: 5; margin-top: 12px; }
    .error { margin-top: 14px; }
    .gap { margin-top: 28px; }
    .none { padding: 24px 0; }
    @media (min-width: 700px) { .tools { grid-template-columns: minmax(0, 1fr) auto; } .tabs { width: fit-content; } .tabs button { padding: 0 20px; } .again { padding: 0 18px; } .again span { display: inline; } .chips { flex-wrap: wrap; overflow: visible; } }
  `,
})
export class Live {
  protected readonly store = inject(Store);
  protected readonly feed = inject(Feed);
  protected readonly tabs: { id: Tab; name: string }[] = [{ id: 'all', name: 'All' }, { id: 'mine', name: 'My shares' }, { id: 'rumours', name: 'Rumours' }, { id: 'saved', name: 'Saved' }];
  protected readonly page = PAGE;
  protected readonly tab = signal<Tab>('all');
  protected readonly find = signal('');
  protected readonly topic = signal('');
  protected readonly opinion = signal((() => { try { return localStorage.getItem(OPINION) === 'yes'; } catch { return false; } })());
  /** A new choice starts at the top again */
  protected readonly many = linkedSignal({ source: () => [this.tab(), this.find(), this.topic(), this.opinion()], computation: () => PAGE });
  protected readonly whole = (n: number) => count.format(n);

  private readonly today = computed(() => this.feed.items().filter((n) => n.kind !== 'Opinion' && Date.now() - Date.parse(n.published_at) < DAY).length);
  protected readonly title = computed(() => (!this.feed.loaded() ? 'Loading the news…' : this.feed.limited() ? 'The newest stories' : `${count.format(this.today())} stories in 24 hours`));
  protected readonly newest = computed(() => {
    const at = this.feed.items().find((n) => n.kind !== 'Opinion')?.published_at;
    return at ? `The newest came out ${ago(at).toLowerCase()}. ` : '';
  });

  private readonly base = computed<NewsItem[]>(() => {
    const items = this.feed.items();
    if (this.tab() === 'mine') return items.filter((n) => n.symbols.some((s) => this.store.followed().has(s)));
    if (this.tab() === 'rumours') return items.filter((n) => n.kind === 'Rumour');
    if (this.tab() === 'saved') {
      const known = new Map(items.map((n) => [n.id, n]));
      return this.feed.saved().map((s) => known.get(s.news_id) ?? { id: s.news_id, title: s.title, url: s.url, source: s.source, published_at: s.published_at, symbols: [], names: {}, topics: [], kind: 'News' as const, tone: 'Neutral' as const, general: true, added_at: s.published_at })
        .filter((n) => safeUrl(n.url)).sort((a, b) => (a.published_at < b.published_at ? 1 : -1));
    }
    return items;
  });
  private readonly wanted = (n: NewsItem) => n.kind !== 'Opinion' || this.opinion() || this.tab() === 'saved';
  protected readonly topics = computed(() => {
    const by = new Map<string, number>();
    for (const n of this.base()) if (this.wanted(n)) for (const t of n.topics) by.set(t, (by.get(t) ?? 0) + 1);
    return [...by].map(([name, c]) => ({ name, count: c })).sort((a, b) => b.count - a.count);
  });
  private readonly matching = computed(() => {
    const words = this.find().toLowerCase().split(/\s+/).filter(Boolean);
    return this.base().filter((n) => (!this.topic() || n.topics.includes(this.topic())) && words.every((w) => `${n.title} ${n.source} ${n.symbols.join(' ')} ${Object.values(n.names).join(' ')}`.toLowerCase().includes(w)));
  });
  protected readonly list = computed(() => this.matching().filter(this.wanted));
  protected readonly hidden = computed(() => this.matching().length - this.list().length);
  protected readonly shown = computed(() => this.list().slice(0, this.many()));
  protected readonly nothing = computed(() => {
    if (!this.feed.loaded()) return 'Loading the news…';
    if (this.find() || this.topic()) return 'No headline matches. Clear the search or choose another topic.';
    if (this.tab() === 'saved') return 'Nothing saved yet. Tap the bookmark beside a story to keep it here.';
    if (this.tab() === 'mine') return this.store.followed().size ? 'No stories on your shares right now. New ones show up here by themselves.' : 'Follow a share, and its news shows up here.';
    return 'No stories right now.';
  });

  protected open(t: Tab): void {
    this.tab.set(t);
    this.topic.set('');
    this.find.set('');
  }
  protected showOpinion(on: boolean): void {
    this.opinion.set(on);
    try { localStorage.setItem(OPINION, on ? 'yes' : 'no'); } catch { /* it holds for this visit */ }
  }
}

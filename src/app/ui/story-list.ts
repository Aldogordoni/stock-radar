import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Feed } from '../core/feed';
import { ago, daysUntil, isoDay, longDay } from '../core/format';
import { NewsItem } from '../core/models';
import { Store } from '../core/store';

/** Stories under the day they came out. Every list of news on the site is this one */
@Component({
  selector: 'app-story-list',
  imports: [RouterLink],
  template: `
    @for (g of groups(); track g.day) {
      @if (days()) { <h2>{{ g.name }}</h2> }
      <ul>
        @for (n of g.list; track n.id) {
          <li [class.lead]="lead() && $first && g.first">
            <div class="what">
              <h3><a [href]="n.url" target="_blank" rel="noopener">{{ n.title }}</a></h3>
              <p class="meta">
                @if (n.fresh) { <span class="new">New</span> }
                @for (s of n.mine; track s) { <a class="sym" [routerLink]="['/stock', s]" [attr.aria-label]="'Open ' + s">{{ s }}</a> }
                @for (s of n.others; track s) { <span class="tick">{{ s }}</span> }
                <span>{{ n.source }}, {{ n.age }}</span>
                @if (n.kind !== 'News') { <span class="kind" [class.rumour]="n.kind === 'Rumour'">{{ n.kind }}</span> }
                @if (n.tone !== 'Neutral') { <span class="mood {{ n.tone }}">{{ n.tone }}</span> }
              </p>
            </div>
            @if (keep()) {
              <button type="button" class="keep" [attr.aria-pressed]="n.kept" [attr.aria-label]="'Save: ' + n.title" (click)="save(n)">
                <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M7 4h10v16l-5-4-5 4z" /></svg>
              </button>
            }
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host { display: block; }
    h2 { font-size: 17px; letter-spacing: 0; color: var(--soft); padding: 16px 0 6px; }
    ul + h2 { padding-top: 30px; }
    li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px; padding: 14px 0; border-top: 1px solid var(--line); }
    h3 { font-size: 18px; line-height: 1.32; text-wrap: pretty; overflow-wrap: anywhere; }
    h3 a { color: inherit; text-decoration: none; }
    h3 a:hover { text-decoration: underline; }
    h3 a:visited { color: var(--soft); }
    .lead h3 { font-size: clamp(23px, 3.2vw, 32px); line-height: 1.14; letter-spacing: -0.015em; font-weight: 700; }
    .meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-top: 8px; font-size: 15px; color: var(--soft); }
    .meta .sym { min-width: 0; padding: 1px 7px; position: relative; }
    .meta .sym::after { content: ''; position: absolute; inset: -9px -3px; }
    .tick { font-weight: 600; }
    .new { background: var(--pin); color: #2b2205; font-weight: 700; font-size: 14px; line-height: 20px; padding: 1px 7px; border-radius: 7px; }
    .kind { font-weight: 600; color: var(--ink); }
    .kind.rumour { color: light-dark(#990f3d, #ff9dba); }
    .keep { width: 44px; height: 44px; margin: -6px -10px 0 0; border: 0; background: none; display: grid; place-items: center; color: var(--soft); border-radius: 50%; }
    .keep:hover { background: var(--well); color: var(--ink); }
    .keep svg { fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round; }
    .keep[aria-pressed='true'] { color: var(--sea); }
    .keep[aria-pressed='true'] svg { fill: currentColor; }
  `,
})
export class StoryList {
  private readonly store = inject(Store);
  private readonly feed = inject(Feed);
  readonly items = input.required<NewsItem[]>();
  readonly days = input(true);
  readonly lead = input(false);
  readonly keep = input(true);

  protected readonly groups = computed(() => {
    const held = new Set(this.store.holdings().map((h) => h.symbol)), kept = this.feed.savedIds();
    const out: { day: string; name: string; first: boolean; list: (NewsItem & { mine: string[]; others: string[]; age: string; fresh: boolean; kept: boolean })[] }[] = [];
    for (const n of this.items()) {
      const day = this.days() ? isoDay(new Date(n.published_at)) : '';
      if (out.at(-1)?.day !== day) {
        const back = day ? -daysUntil(day) : 0;
        out.push({ day, name: back <= 0 ? 'Today' : back === 1 ? 'Yesterday' : longDay(day), first: !out.length, list: [] });
      }
      const mine = n.symbols.filter((s) => held.has(s)).slice(0, 4);
      out.at(-1)!.list.push({ ...n, mine, others: n.symbols.filter((s) => !held.has(s)).slice(0, Math.max(0, 3 - mine.length)), age: ago(n.published_at), fresh: this.feed.isNew(n), kept: kept.has(n.id) });
    }
    return out;
  });
  protected save(n: NewsItem): void {
    void this.feed.keep({ news_id: n.id, title: n.title, url: n.url, source: n.source, published_at: n.published_at });
  }
}

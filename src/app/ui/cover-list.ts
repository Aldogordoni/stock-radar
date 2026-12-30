import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ago, safeUrl } from '../core/format';
import { Covered } from '../core/feed';
import { Store } from '../core/store';

/** What most outlets write about right now. Grouped by the server's rules, with no writing in between */
@Component({
  selector: 'app-cover-list',
  imports: [RouterLink],
  template: `
    <ul>
      @for (c of rows(); track c.id) {
        <li>
          <h3><a [href]="c.url" target="_blank" rel="noopener">{{ c.title }}</a></h3>
          <p class="meta">
            @for (s of c.mine; track s) { <a class="sym" [routerLink]="['/stock', s]" [attr.aria-label]="'Open ' + s">{{ s }}</a> }
            <span>{{ c.source }}, {{ c.age }}</span>
            @if (c.topic) { <span>{{ c.topic }}</span> }
            @if (c.kind === 'Rumour') { <span class="rumour">Rumour</span> }
            @if (c.tone !== 'Neutral') { <span class="mood {{ c.tone }}">{{ c.tone }}</span> }
          </p>
          @if (c.rest.length) {
            <details><summary>{{ c.sources > 1 ? c.sources + ' outlets' : 'More from this outlet' }}, {{ c.stories }} stories</summary>
              <ol>@for (n of c.rest; track n.id) { <li><a [href]="n.url" target="_blank" rel="noopener">{{ n.title }}</a> <span class="soft">{{ n.source }}, {{ n.age }}</span></li> }</ol>
            </details>
          } @else if (c.sources > 1) { <p class="meta">{{ c.sources }} outlets</p> }
        </li>
      }
    </ul>
  `,
  styles: `
    ul > li { padding: 15px 0 10px; border-top: 1px solid var(--line); }
    h3 { font-size: 19px; line-height: 1.28; text-wrap: pretty; }
    h3 a { color: inherit; text-decoration: none; }
    h3 a:hover { text-decoration: underline; }
    .meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin-top: 6px; font-size: 15px; color: var(--soft); }
    .meta .sym { min-width: 0; padding: 1px 7px; position: relative; }
    .meta .sym::after { content: ''; position: absolute; inset: -9px -3px; }
    .rumour { font-weight: 600; color: light-dark(#990f3d, #ff9dba); }
    summary { cursor: pointer; min-height: 40px; display: inline-flex; align-items: center; gap: 7px; font-size: 16px; font-weight: 600; color: var(--sea); list-style: none; }
    summary::-webkit-details-marker { display: none; }
    summary::after { content: ''; width: 8px; height: 8px; border: solid currentColor; border-width: 0 2px 2px 0; transform: translateY(-2px) rotate(45deg); }
    details[open] summary::after { transform: translateY(2px) rotate(225deg); }
    ol { display: grid; gap: 12px; padding: 4px 0 12px 16px; border-left: 2px solid var(--line); margin-left: 2px; }
    ol li { font-size: 16px; line-height: 1.35; }
    ol a { color: var(--ink); }
    ol span { white-space: nowrap; font-size: 15px; }
  `,
})
export class CoverList {
  private readonly store = inject(Store);
  readonly items = input.required<Covered[]>();
  protected readonly rows = computed(() => {
    const mine = this.store.followed();
    return this.items().filter((c) => safeUrl(c.url)).map((c) => ({ ...c, age: ago(c.at), mine: c.symbols.filter((s) => mine.has(s)).slice(0, 4), rest: c.list.filter((n) => n.url !== c.url).slice(0, 8).map((n) => ({ ...n, age: ago(n.published_at) })) }));
  });
}

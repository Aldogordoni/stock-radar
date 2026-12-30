import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { safeUrl } from '../core/format';
import { AnalysedEvent } from '../core/models';
import { Store } from '../core/store';
import { Way } from './way';

/** Analysed events: what happened, why it matters, whom it touches */
@Component({
  selector: 'app-event-list',
  imports: [RouterLink, Way],
  template: `
    @for (e of rows(); track e.title) {
      <article>
        <div class="text">
          <h3>{{ e.title }}</h3>
          <p class="meta"><span>{{ e.topic }}</span><span [class.rumour]="e.sure === 'Rumour'" class="sure">{{ e.sure }}</span></p>
          <p>{{ e.what }}</p>
          <p><strong>Why it matters:</strong> {{ e.why }}</p>
          @if (e.watch) { <p><strong>Watch for:</strong> {{ e.watch }}</p> }
          <p class="links">@for (l of e.links; track l.url) { <a [href]="l.url" target="_blank" rel="noopener">{{ l.source }}</a> }</p>
        </div>
        @if (e.effects.length) {
          <ul aria-label="Who it touches">
            @for (x of e.effects; track x.name) {
              <li [class.mine]="x.mine"><app-way [way]="x.way" /><span>@if (x.symbol) { <a [routerLink]="['/stock', x.symbol]">{{ x.name }}</a> } @else { <b>{{ x.name }}</b> }@if (x.mine) { <em>yours</em> }<small>{{ x.why }}</small></span></li>
            }
          </ul>
        }
      </article>
    }
  `,
  styles: `
    :host { display: block; }
    article { padding: 22px 0 20px; border-top: 1px solid var(--line); display: grid; gap: 14px 40px; }
    article:first-child { border-top: 0; padding-top: 8px; }
    .text { display: grid; gap: 9px; align-content: start; max-width: 68ch; }
    h3 { font-size: clamp(21px, 2.3vw, 26px); line-height: 1.18; font-weight: 700; letter-spacing: -0.012em; text-wrap: balance; }
    .meta { display: flex; flex-wrap: wrap; gap: 2px 12px; font-size: 15px; color: var(--soft); margin-top: -3px; }
    .sure { font-weight: 600; color: var(--ink); }
    .sure.rumour { color: light-dark(#990f3d, #ff9dba); }
    .links { display: flex; flex-wrap: wrap; gap: 0 18px; font-size: 16px; }
    .links a { display: inline-flex; align-items: center; min-height: 36px; font-weight: 600; }
    ul { background: var(--well); border-radius: 12px; padding: 8px 14px; align-self: start; }
    li { display: grid; grid-template-columns: 13px minmax(0, 1fr); gap: 10px; padding: 6px 0; line-height: 1.3; font-size: 16px; }
    li app-way { height: 21px; }
    li a, li b { font-weight: 700; color: var(--ink); }
    li a { text-decoration-color: var(--soft); }
    li small { font-size: 15px; margin-left: 8px; color: var(--soft); }
    li em { font-style: normal; font-size: 14px; font-weight: 700; background: var(--pin); color: #2b2205; border-radius: 6px; padding: 0 6px; margin-left: 7px; }
    @media (min-width: 760px) { article { grid-template-columns: minmax(0, 1fr) 236px; } li small { display: block; margin: 0; } }
  `,
})
export class EventList {
  private readonly store = inject(Store);
  readonly events = input.required<AnalysedEvent[]>();
  protected readonly rows = computed(() => {
    const mine = this.store.followed();
    return this.events().map((e) => ({ ...e, links: e.links.filter((l) => safeUrl(l.url)), effects: e.effects.map((x) => ({ ...x, mine: !!x.symbol && mine.has(x.symbol) })) }));
  });
}

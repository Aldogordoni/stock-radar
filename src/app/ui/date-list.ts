import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { dayOf, inDays, safeUrl } from '../core/format';
import { MarketEvent } from '../core/models';

@Component({
  selector: 'app-date-list',
  imports: [RouterLink],
  template: `
    <ol>
      @for (e of rows(); track e.id) {
        <li>
          <div class="day num" [class.about]="e.vague"><strong>{{ e.date }}</strong><span>{{ e.month }}</span></div>
          <div class="what">
            <h3>{{ e.title }}@if (e.symbol && linked()) { <a class="sym" [routerLink]="['/stock', e.symbol]" [attr.aria-label]="'Open ' + e.symbol">{{ e.symbol }}</a> }</h3>
            <p class="small soft">{{ e.when }}</p>
            @if (full()) {
              @if (e.detail) { <p class="small">{{ e.detail }}</p> }
              @if (e.source_name) { <p class="small soft">Source: @if (e.link) { <a [href]="e.link" target="_blank" rel="noopener">{{ e.source_name }}</a> } @else { {{ e.source_name }} }</p> }
            }
          </div>
        </li>
      }
    </ol>
  `,
  styles: `
    li { display: grid; grid-template-columns: 62px minmax(0, 1fr); gap: 16px; padding: 14px 0; border-top: 1px solid var(--line); }
    li:last-child { border-bottom: 1px solid var(--line); }
    .day { display: grid; align-content: start; text-align: left; line-height: 1.05; }
    .day strong { font-size: 28px; font-weight: 700; letter-spacing: -0.02em; }
    .day span { font-size: 15px; color: var(--soft); margin-top: 3px; }
    .day.about strong { font-size: 19px; line-height: 28px; }
    h3 { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; }
    .what { display: grid; gap: 2px; align-content: start; max-width: 70ch; }
    .what > .small + .small { margin-top: 4px; }
  `,
})
export class DateList {
  readonly events = input.required<MarketEvent[]>();
  readonly full = input(false);
  readonly linked = input(true);
  protected readonly rows = computed(() => this.events().map((e) => {
    const d = dayOf(e.day), vague = !e.confirmed && e.time_text.startsWith('Expected');
    return {
      ...e, vague, link: safeUrl(e.source_url),
      date: vague ? 'About' : String(d.getDate()), month: vague ? `${d.getDate()} ${d.toLocaleDateString('en-GB', { month: 'short' })}` : d.toLocaleDateString('en-GB', { month: 'short' }),
      when: [inDays(e.day), vague ? '' : d.toLocaleDateString('en-GB', { weekday: 'long' }), e.time_text || (e.confirmed ? '' : 'Expected date')].filter(Boolean).join(', '),
    };
  }));
}

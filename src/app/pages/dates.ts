import { Component, computed, inject, signal } from '@angular/core';
import { saveFile, toCalendarFile } from '../core/calendar-file';
import { dayOf, daysUntil, monthText } from '../core/format';
import { EventKind, MarketEvent } from '../core/models';
import { Store } from '../core/store';
import { DateList } from '../ui/date-list';

type Filter = 'mine' | 'results' | 'economy' | 'closed';
const KINDS: Record<Filter, EventKind[]> = {
  mine: ['results', 'unlock', 'rates', 'data', 'market', 'tax'], results: ['results', 'unlock'], economy: ['rates', 'data'], closed: ['market', 'tax'],
};

@Component({
  selector: 'app-dates',
  imports: [DateList],
  template: `
    <section class="section wrap">
      <div class="head">
        <div>
          <h1>{{ title() }}</h1>
          <p class="lede">Dates marked “About” or “Expected” are not confirmed by the company yet and can move.</p>
        </div>
        <button type="button" class="btn" (click)="download()">Add these to my calendar</button>
      </div>
      <div class="filters" role="group" aria-label="Which dates">
        @for (f of filters; track f.id) { <button type="button" [attr.aria-pressed]="filter() === f.id" (click)="filter.set(f.id)">{{ f.name }}</button> }
      </div>
      @for (m of months(); track m.name) {
        <h2>{{ m.name }}</h2>
        <app-date-list [events]="m.list" [full]="true" />
      } @empty { <p class="lede">No dates of this kind are known for your holdings yet.</p> }
      @if (more()) { <p class="gap"><button type="button" class="btn" (click)="all.set(true)">Show the rest of the year</button></p> }
    </section>
  `,
  styles: `
    .filters { display: flex; gap: 8px; overflow-x: auto; padding: 3px 3px 12px; margin-inline: -3px; scrollbar-width: none; }
    .filters button { flex: none; min-height: 44px; padding: 0 18px; border-radius: 999px; border: 1.5px solid var(--line); background: none; font-weight: 600; font-size: 16px; }
    .filters button[aria-pressed='true'] { background: var(--ink); border-color: var(--ink); color: var(--paper); }
    h2 { margin: 26px 0 12px; }
    .gap { margin-top: 24px; }
  `,
})
export class Dates {
  private readonly store = inject(Store);
  protected readonly filter = signal<Filter>('mine');
  protected readonly all = signal(false);
  protected readonly filters: { id: Filter; name: string }[] = [
    { id: 'mine', name: 'Everything' }, { id: 'results', name: 'My companies' }, { id: 'economy', name: 'Rates and economy' }, { id: 'closed', name: 'Closures and tax' },
  ];
  private readonly chosen = computed(() => this.store.mine().filter((e) => KINDS[this.filter()].includes(e.kind)));
  private readonly shown = computed(() => (this.all() ? this.chosen() : this.chosen().filter((e) => daysUntil(e.day) <= 100)));
  protected readonly more = computed(() => this.shown().length < this.chosen().length);
  protected readonly months = computed(() => {
    const by = new Map<string, MarketEvent[]>();
    for (const e of this.shown()) { const m = monthText(e.day); by.set(m, [...(by.get(m) ?? []), e]); }
    return [...by].map(([name, list]) => ({ name, list }));
  });
  protected readonly title = computed(() => {
    const next = this.store.mine().find((e) => e.kind === 'results' || e.kind === 'unlock');
    return next ? `Next up: ${next.title}, ${dayOf(next.day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : 'Dates to watch';
  });
  protected download(): void {
    saveFile('stock-radar-dates.ics', 'text/calendar', toCalendarFile(this.shown()));
  }
}

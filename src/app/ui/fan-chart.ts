import { Component, computed, DestroyRef, ElementRef, inject, input, signal } from '@angular/core';
import { daysUntil, gbpWhole, gbpExact, isoDay } from '../core/format';
import { MarketEvent } from '../core/models';
import { rangeOf } from '../core/outlook';

interface Pin { x: number; label: string; row: number; many: number; }

/**
 * The horizon: today's value on the left, and how wide the usual swings spread as time passes.
 * Dates that could move it stand on the line as pins.
 */
@Component({
  selector: 'app-fan-chart',
  template: `
    <svg [attr.viewBox]="'0 0 ' + width() + ' ' + height()" [attr.width]="width()" [attr.height]="height()" role="img" [attr.aria-label]="words()">
      <path class="wide" [attr.d]="wide()" />
      <path class="likely" [attr.d]="likely()" />
      <line class="level" [attr.x1]="0" [attr.x2]="width()" [attr.y1]="level()" [attr.y2]="level()" />
      @for (m of months(); track m.x) { <text class="month" [attr.x]="m.x" [attr.y]="height() - 6" text-anchor="middle">{{ m.name }}</text> }
      @for (p of pins(); track p.x) {
        <line class="stem" [attr.x1]="p.x" [attr.x2]="p.x" [attr.y1]="level()" [attr.y2]="floor() + p.row * 17 - 12" />
        <circle class="pin" [attr.cx]="p.x" [attr.cy]="level()" [attr.r]="p.many > 1 ? 7 : 5" />
        @if (p.label) { <text class="who" [attr.x]="p.x" [attr.y]="floor() + p.row * 17" text-anchor="middle">{{ p.label }}</text> }
      }
      <circle class="now" cx="7" [attr.cy]="level()" r="7" />
      <text class="edge" [attr.x]="width() - 8" [attr.y]="ends().high" text-anchor="end">{{ money(range().high) }}</text>
      <text class="edge" [attr.x]="width() - 8" [attr.y]="ends().low" text-anchor="end">{{ money(range().low) }}</text>
    </svg>
  `,
  styles: `
    :host { display: block; min-height: 380px; }
    @media (max-width: 599px) { :host { min-height: 330px; } }
    svg { display: block; overflow: visible; max-width: 100%; }
    text { font-size: 14px; font-weight: 600; fill: var(--on-deep-soft); }
    .wide { fill: #1a5b62; }
    .likely { fill: #2f929a; }
    .level { stroke: #eef7f5; stroke-width: 1.5; stroke-dasharray: 2 5; stroke-linecap: round; }
    .stem { stroke: #f4cd6e; stroke-width: 1; opacity: 0.55; }
    .pin { fill: #f4cd6e; stroke: #08393e; stroke-width: 2; }
    .now { fill: #eef7f5; }
    .who { fill: #f4cd6e; font-size: 13px; }
    .edge { font-size: 18px; font-weight: 700; fill: #ffffff; paint-order: stroke; stroke: #08393e; stroke-width: 4px; stroke-linejoin: round; }
  `,
})
export class FanChart {
  readonly value = input.required<number>();
  readonly vol = input.required<number>();
  readonly days = input(91);
  readonly events = input<MarketEvent[]>([]);
  readonly name = input('Portfolio');

  protected readonly width = signal(Math.min(1120, Math.max(300, innerWidth - 40)));
  protected readonly height = computed(() => (this.width() < 560 ? 330 : 380));
  protected readonly floor = computed(() => this.height() - 62);
  private readonly top = 14;

  protected readonly range = computed(() => rangeOf(this.value(), this.vol(), this.days()));
  private readonly outer = computed(() => rangeOf(this.value(), this.vol(), this.days(), 2));
  private readonly y = computed(() => {
    const { low, high } = this.outer(), top = this.top, bottom = this.floor() - 26;
    return (v: number) => bottom - ((v - low) / (high - low || 1)) * (bottom - top);
  });
  private readonly x = computed(() => (d: number) => 7 + (d / this.days()) * (this.width() - 7));
  protected readonly level = computed(() => this.y()(this.value()));
  protected readonly wide = computed(() => this.band(2));
  protected readonly likely = computed(() => this.band(1));
  protected readonly ends = computed(() => {
    const { low, high } = this.range();
    return { high: this.y()(high) - 9, low: this.y()(low) + 23 };
  });

  private band(spread: number): string {
    const upper: string[] = [], lower: string[] = [], n = 48;
    for (let i = 0; i <= n; i++) {
      const d = this.days() * (i / n) ** 2, r = rangeOf(this.value(), this.vol(), d, spread), x = this.x()(d).toFixed(1);
      upper.push(`${x} ${this.y()(r.high).toFixed(1)}`);
      lower.unshift(`${x} ${this.y()(r.low).toFixed(1)}`);
    }
    return 'M' + [...upper, ...lower].join('L') + 'Z';
  }
  protected readonly months = computed(() => {
    const out: { x: number; name: string }[] = [], now = new Date(), step = this.days() > 200 && this.width() < 560 ? 2 : 1;
    for (let i = 1, d = new Date(now.getFullYear(), now.getMonth() + 1, 1, 12); ; i++, d = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12)) {
      const x = this.x()(daysUntil(isoDay(d), now));
      if (x > this.width() - 16) return out;
      if (x > 24 && i % step === 0) out.push({ x, name: d.toLocaleDateString('en-GB', { month: 'short' }) });
    }
  });
  protected readonly pins = computed<Pin[]>(() => {
    const pins: (Pin & { names: Set<string> })[] = [];
    for (const e of this.events()) {
      if (e.kind === 'market' || e.kind === 'data') continue;
      const d = daysUntil(e.day);
      if (d < 1 || d > this.days()) continue;
      const x = Math.min(this.x()(d), this.width() - 8), label = e.symbol ?? (e.kind === 'tax' ? 'ISA' : e.title.startsWith('US') ? 'Fed' : 'BoE'), last = pins.at(-1);
      if (last && x - last.x < 16) { last.many++; last.names.add(label); } else pins.push({ x, label, row: 0, many: 1, names: new Set([label]) });
    }
    // Labels take one of two lines, and stay away where neither has room
    const ends = [-99, -99];
    for (const p of pins) {
      const names = [...p.names];
      p.label = names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0];
      const half = p.label.length * 4.2 + 5, from = p.x - half;
      p.row = from > ends[0] ? 0 : from > ends[1] ? 1 : -1;
      if (p.row < 0 || p.x + half > this.width() + 4 || from < -4) { p.label = ''; p.row = 0; } else ends[p.row] = p.x + half;
    }
    return pins;
  });
  protected readonly money = (n: number) => (n >= 1000 ? gbpWhole(n) : gbpExact(n));
  protected readonly words = computed(() => `${this.name()} is worth ${this.money(this.value())} today. Over ${this.days()} days its usual swings span ${this.money(this.range().low)} to ${this.money(this.range().high)}.`);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const watch = new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w > 0) this.width.set(w); });
    watch.observe(host);
    inject(DestroyRef).onDestroy(() => watch.disconnect());
  }
}

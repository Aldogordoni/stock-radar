import { Component, computed, inject, signal } from '@angular/core';
import { ago, safeUrl, stampText } from '../core/format';
import { Store } from '../core/store';

const MOODS = ['Positive', 'Neutral', 'Negative'] as const;

@Component({
  selector: 'app-news',
  template: `
    <section class="section wrap">
      <h1>{{ store.scans()[0]?.headline || 'News on your shares' }}</h1>
      @if (store.scans()[0]; as scan) { <p class="lede">Last scan {{ stamp(scan.at) }}. The tone is Claude’s reading of each story, not a price forecast.</p> }
      <div class="cols">
        <div>
          <h2>My shares</h2>
          <ul>
            @for (n of news(); track n.url + n.title) {
              <li>
                <span class="sym">{{ n.symbol }}</span>
                <div>
                  <h3>@if (n.link) { <a [href]="n.link" target="_blank" rel="noopener">{{ n.title }}</a> } @else { {{ n.title }} }</h3>
                  <p class="small soft">{{ n.source }}, {{ n.age }}@if (n.mood) { <span class="mood {{ n.mood }}">{{ n.mood }}</span> }</p>
                </div>
              </li>
            } @empty { <li class="soft none">No stories on your shares in the latest scans. Open a holding to see its own news.</li> }
          </ul>
        </div>
        <div>
          <h2>On the radar</h2>
          <p class="soft small">Shares you don’t own that are being talked about. Rumours are often wrong.</p>
          <ul>
            @for (r of radar(); track r.symbol) {
              <li>
                <span class="sym other">{{ r.symbol }}</span>
                <div>
                  <h3>{{ r.name }}</h3>
                  <p>{{ r.title }}</p>
                  <p class="small soft">{{ r.theme }}, <strong [class.fall]="r.kind === 'Rumour'">{{ r.kind.toLowerCase() }}</strong>@if (r.mood) { <span class="mood {{ r.mood }}">{{ r.mood }}</span> }</p>
                  <p class="acts">@if (r.link) { <a [href]="r.link" target="_blank" rel="noopener">Read the story</a> }
                    <button type="button" class="btn plain" [disabled]="watched().has(r.symbol) || busy() === r.symbol" (click)="watch(r.symbol, r.name)">{{ watched().has(r.symbol) ? 'Watching' : 'Watch' }}</button></p>
                </div>
              </li>
            } @empty { <li class="soft none">Nothing on the radar right now.</li> }
          </ul>
        </div>
      </div>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    </section>
  `,
  styles: `
    .cols { display: grid; gap: 40px 64px; margin-top: 32px; }
    h2 { margin-bottom: 6px; }
    ul { margin-top: 10px; }
    li { display: grid; grid-template-columns: 68px minmax(0, 1fr); gap: 14px; padding: 16px 0; border-top: 1px solid var(--line); }
    li .sym { align-self: start; margin-top: 1px; }
    li.none { display: block; }
    h3 a { color: inherit; text-decoration: none; }
    h3 a:hover { text-decoration: underline; }
    .mood { margin-left: 10px; }
    .acts { display: flex; align-items: center; gap: 12px; min-height: 44px; }
    .acts .btn { min-height: 44px; }
    @media (min-width: 900px) { .cols { grid-template-columns: 1fr 1fr; } }
  `,
})
export class News {
  protected readonly store = inject(Store);
  protected readonly busy = signal('');
  protected readonly error = signal('');
  protected readonly stamp = stampText;
  private readonly held = computed(() => new Set(this.store.holdings().map((h) => h.symbol)));
  protected readonly watched = computed(() => new Set([...this.held(), ...this.store.watchlist().map((w) => w.symbol)]));
  private readonly mood = (m: string | undefined) => MOODS.find((x) => x === m) ?? '';
  protected readonly news = computed(() => {
    const seen = new Set<string>();
    return this.store.scans().flatMap((s) => s.news).filter((n) => this.watched().has(n.symbol) && !seen.has(n.title) && seen.add(n.title))
      .sort((a, b) => (a.when < b.when ? 1 : -1)).slice(0, 30).map((n) => ({ ...n, link: safeUrl(n.url), age: ago(n.when), mood: this.mood(n.mood) }));
  });
  protected readonly radar = computed(() => {
    const seen = new Set<string>();
    return this.store.scans().slice(0, 4).flatMap((s) => s.radar).filter((r) => !this.held().has(r.symbol) && !seen.has(r.symbol) && seen.add(r.symbol)).slice(0, 12).map((r) => ({ ...r, link: safeUrl(r.url), mood: this.mood(r.mood) }));
  });
  protected async watch(symbol: string, name: string): Promise<void> {
    this.busy.set(symbol);
    this.error.set('');
    try { await this.store.watch({ symbol, name }); } catch { this.error.set(`${symbol} wasn’t saved. Try again.`); }
    this.busy.set('');
  }
}

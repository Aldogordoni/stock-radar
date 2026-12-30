import { computed, inject, Service, signal } from '@angular/core';
import { Api } from './api';
import { safeUrl } from './format';
import { eventsOf } from '../../../supabase/functions/news/events';
import { Front, Headline, NewsItem, SavedStory } from './models';

const SEEN = 'stock-radar-seen', MIN = 60_000;
/** The server collects every 10 minutes. Past this, something is late and the page asks for it */
const LATE = 25 * MIN;

/** One event, with the stories on it. Visitors get the count without the list */
export interface Covered extends Headline { id: string; stories: number; sources: number; list: NewsItem[] }

/** The same headline can come from two sources: the first one published stays */
export function unique(list: NewsItem[]): NewsItem[] {
  const by = new Map<string, NewsItem>();
  for (const n of [...list].sort((a, b) => (a.published_at < b.published_at ? -1 : 1))) {
    const key = n.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), old = by.get(key);
    if (!old) by.set(key, n);
    else by.set(key, { ...old, symbols: [...new Set([...old.symbols, ...n.symbols])], general: old.general || n.general });
  }
  return [...by.values()].filter((n) => safeUrl(n.url)).reverse();
}

@Service()
export class Feed {
  private readonly api = inject(Api);
  private live = false;
  private timer?: ReturnType<typeof setInterval>;
  private opening?: Promise<void>;
  private readonly all = signal<NewsItem[]>([]);

  readonly items = computed(() => unique(this.all()));
  readonly front = signal<Front | null>(null);
  readonly analysis = computed(() => this.front()?.analysis ?? null);
  /** Stories of several outlets on one event, best covered first. Without what the analysis covers already */
  readonly covered = computed<Covered[]>(() => {
    const told = new Set(this.analysis()?.body.events.flatMap((e) => e.links.map((l) => l.url)));
    const list: Covered[] = this.limited()
      ? (this.front()?.top ?? []).map((t) => ({ ...t, id: t.url, list: [] }))
      : eventsOf(this.items()).slice(0, 60).map((e) => ({ id: e.id, title: e.lead.title, url: e.lead.url, source: e.lead.source, at: e.last, tone: e.up > e.down ? 'Positive' : e.down > e.up ? 'Negative' : 'Neutral', kind: e.lead.kind, topic: e.topics[0] ?? '', symbols: e.symbols, stories: e.stories.length, sources: e.sources.length, list: e.stories }));
    // An event that several outlets carry comes before one lone story
    return list.filter((c) => !/\bEPS\b/.test(c.title) && !told.has(c.url) && !c.list.some((n) => told.has(n.url))).sort((a, b) => +(b.sources > 1) - +(a.sources > 1));
  });
  /** Nothing older is left on the server */
  readonly end = signal(false);
  /** Stories that arrived while the page was open. They wait, so that the text doesn't move under the reader */
  readonly waiting = signal<NewsItem[]>([]);
  readonly saved = signal<SavedStory[]>([]);
  readonly savedIds = computed(() => new Set(this.saved().map((s) => s.news_id)));
  readonly checkedAt = signal(0);
  readonly busy = signal(false);
  readonly loaded = signal(false);
  readonly problem = signal('');
  /** Visitors get the newest general stories only */
  readonly limited = signal(false);
  /** The end of the last visit: what was added after it is new */
  readonly seen = (() => { try { return localStorage.getItem(SEEN) ?? ''; } catch { return ''; } })();

  constructor() {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.leave();
      else if (Date.now() - this.checkedAt() > 2 * MIN && this.checkedAt()) void (this.live ? this.check() : this.openFront());
    });
  }
  isNew = (n: NewsItem) => !!this.seen && !this.limited() && Date.parse(n.added_at) > Date.parse(this.seen);

  open(): Promise<void> {
    return (this.opening ??= (async () => {
      this.limited.set(false);
      this.live = true;
      void this.openFront();
      try {
        const [news, saved] = await Promise.all([this.api.news(), this.api.saved()]);
        if (!this.live) return;
        this.all.set(news);
        this.saved.set(saved);
        this.checkedAt.set(Date.now());
        this.problem.set('');
        const newest = Math.max(0, ...news.map((n) => Date.parse(n.added_at)));
        if (Date.now() - newest > LATE) void this.collect();
      } catch { this.problem.set('The news couldn’t be loaded. Check your connection and try again.'); }
      this.loaded.set(true);
      clearInterval(this.timer);
      this.timer = setInterval(() => { if (!document.hidden) void this.check(); }, 2 * MIN);
    })());
  }
  /** The analysis, and for visitors the newest headlines too */
  async openFront(): Promise<void> {
    try { this.front.set(await this.api.front()); }
    catch { if (!this.front()) this.problem.set('The news couldn’t be loaded. Check your connection and try again.'); }
    if (this.live) return;
    this.limited.set(true);
    this.all.set((this.front()?.latest ?? []).map((n) => ({ id: n.url, title: n.title, url: n.url, source: n.source, published_at: n.at, symbols: n.symbols, names: {}, topics: n.topic ? [n.topic] : [], kind: n.kind, tone: n.tone, general: true, added_at: n.at })));
    this.checkedAt.set(Date.now());
    this.loaded.set(true);
  }
  async older(): Promise<void> {
    const last = this.all().reduce((m, n) => (n.kind !== 'Opinion' && n.published_at < m ? n.published_at : m), '9');
    if (!this.live || this.busy() || last === '9') return;
    this.busy.set(true);
    try {
      const more = await this.api.news({ before: last }), known = new Set(this.all().map((n) => n.id)), add = more.filter((n) => !known.has(n.id));
      this.all.update((l) => [...l, ...add]);
      if (!add.length) this.end.set(true);
    } catch { this.problem.set('Older stories couldn’t be loaded. Try again.'); }
    this.busy.set(false);
  }
  close(): void {
    this.live = false;
    this.opening = undefined;
    clearInterval(this.timer);
    for (const s of [this.all, this.waiting, this.saved]) (s as { set(v: never[]): void }).set([]);
    this.loaded.set(false);
    this.end.set(false);
    void this.openFront();
  }

  private newest = () => [...this.all(), ...this.waiting()].reduce((m, n) => (n.added_at > m ? n.added_at : m), '');
  /** Anything new in the database? */
  private async check(): Promise<void> {
    try {
      const since = this.newest(), known = new Set(this.all().map((n) => n.id));
      const more = (await this.api.news({ since: since || undefined })).filter((n) => !known.has(n.id));
      if (!this.live) return;
      if (more.length) this.waiting.update((w) => [...more, ...w.filter((x) => !more.some((n) => n.id === x.id))]);
      this.checkedAt.set(Date.now());
      void this.openFront();
    } catch { /* the next check tries again */ }
  }
  show(): void {
    const more = this.waiting();
    this.waiting.set([]);
    this.all.update((l) => [...more, ...l.filter((x) => !more.some((n) => n.id === x.id))]);
  }
  /** Reads the sources now, then shows what is there. Also after a share is added, whose older stories count too */
  async collect(): Promise<void> {
    if (!this.live || this.busy()) return;
    this.busy.set(true);
    this.problem.set('');
    try {
      await this.api.collectNews();
      const news = await this.api.news();
      if (this.live) { this.all.set(news); this.waiting.set([]); this.checkedAt.set(Date.now()); }
    } catch (e) { this.problem.set((e as Error).message); }
    this.busy.set(false);
  }
  async keep(n: SavedStory): Promise<void> {
    const { news_id, title, url, source, published_at } = n, on = this.savedIds().has(news_id), before = this.saved();
    this.saved.update((l) => (on ? l.filter((s) => s.news_id !== news_id) : [{ news_id, title, url, source, published_at }, ...l]));
    if (!this.live) return;
    try { await (on ? this.api.dropStory(news_id) : this.api.saveStory({ news_id, title, url, source, published_at })); }
    catch { this.saved.set(before); this.problem.set('That wasn’t saved. Check your connection and try again.'); }
  }
  private leave(): void {
    if (this.live && this.loaded()) try { localStorage.setItem(SEEN, new Date().toISOString()); } catch { /* then nothing is marked as new */ }
  }
}

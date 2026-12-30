import { computed, inject, Service, signal } from '@angular/core';
import { Api, HoldingInput } from './api';
import { DEMO_HOLDINGS } from './demo';
import { Feed } from './feed';
import { daysUntil } from './format';
import { Alert, Holding, LiveRow, MarketEvent, Member, Overview, Position, Watch } from './models';
import { Push } from './push';
import { estimateOf, INSIDE, portfolioVol } from './outlook';

export type Mode = 'visitor' | 'demo' | 'member';
/** How far back a result date from the live source may replace an expected one */
const SAME_RESULT = 45;

@Service()
export class Store {
  private readonly api = inject(Api);
  private readonly feed = inject(Feed);
  private readonly push = inject(Push);
  private started?: Promise<void>;

  readonly mode = signal<Mode>('visitor');
  readonly member = signal<Member | null>(null);
  readonly loading = signal(false);
  readonly problem = signal('');
  readonly holdings = signal<Holding[]>([]);
  readonly watchlist = signal<Watch[]>([]);
  readonly alerts = signal<Alert[]>([]);
  readonly market = signal<Overview | null>(null);
  private readonly dates = signal<MarketEvent[]>([]);

  /** Every share whose news counts as this person's own */
  readonly followed = computed(() => new Set([...this.holdings(), ...this.watchlist()].map((x) => x.symbol)));

  private readonly rows = computed(() => new Map((this.market()?.rows ?? []).map((r) => [r.symbol, r] as [string, LiveRow])));

  /** Every date still to come. A date from the live source takes the place of an expected one */
  readonly events = computed<MarketEvent[]>(() => {
    const list = this.dates().filter((e) => daysUntil(e.day) >= 0);
    for (const h of this.holdings()) {
      const next = this.rows().get(h.symbol)?.next;
      if (!next || daysUntil(next.day) < 0) continue;
      const i = list.findIndex((e) => e.symbol === h.symbol && e.kind === 'results' && Math.abs(daysUntil(e.day) - daysUntil(next.day)) <= SAME_RESULT);
      if (i >= 0 && list[i].confirmed) continue;
      const hour = next.hour === 'amc' ? 'After the US close' : next.hour === 'bmo' ? 'Before the US open' : '';
      const e: MarketEvent = {
        id: `live-${h.symbol}-${next.day}`, day: next.day, time_text: hour, title: `${h.name || h.symbol} results`, kind: 'results', symbol: h.symbol, confirmed: false,
        detail: 'Results for the last quarter and the outlook for the next one. Prices often jump or drop more on this day than on any other.' + (next.eps !== null ? ` Analysts expect earnings of $${next.eps.toFixed(2)} a share.` : ''),
        source_name: 'Finnhub', source_url: 'https://finnhub.io',
      };
      if (i >= 0) list[i] = e; else list.push(e);
    }
    return list.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  });

  readonly positions = computed<Position[]>(() => {
    const fx = this.market()?.fx ?? null;
    const list = this.holdings().map((holding) => {
      const row = this.rows().get(holding.symbol);
      let price = holding.last_price_gbp, live = false, priceAt = Date.parse(holding.last_price_at);
      if (row?.price) {
        let p = row.currency === 'USD' ? (fx ? row.price * fx : 0) : row.price;
        // London prices come in pounds or in pence
        if (row.currency === 'GBP' && price > 0 && p / price > 30) p /= 100;
        // A price far from the last one known is a mix-up of two listings, not a move
        if (p > 0 && (price <= 0 || (p / price > 0.2 && p / price < 5))) { price = p; live = true; priceAt = row.at ?? Date.now(); }
      }
      const [estimate, betaEstimate] = estimateOf(holding);
      const value = price * holding.quantity;
      return {
        holding, price, value, live, priceAt,
        gain: value - holding.cost_gbp, gainPct: holding.cost_gbp > 0 ? value / holding.cost_gbp - 1 : 0, weight: 0,
        change: live && row?.change != null ? row.change / 100 : null,
        vol: row?.vol ? row.vol / 100 : estimate, volMeasured: !!row?.vol, beta: row?.beta ?? betaEstimate,
        high: row?.high && fx && row.currency === 'USD' ? row.high * fx : null, low: row?.low && fx && row.currency === 'USD' ? row.low * fx : null,
        next: this.events().find((e) => e.symbol === holding.symbol) ?? null,
      } satisfies Position;
    });
    const total = list.reduce((n, p) => n + p.value, 0);
    return list.map((p) => ({ ...p, weight: total ? p.value / total : 0 })).sort((a, b) => b.value - a.value);
  });

  readonly total = computed(() => this.positions().reduce((n, p) => n + p.value, 0));
  readonly cost = computed(() => this.holdings().reduce((n, h) => n + h.cost_gbp, 0));
  readonly gain = computed(() => this.total() - this.cost());
  readonly vol = computed(() => portfolioVol(this.positions()));
  readonly measured = computed(() => this.positions().reduce((n, p) => n + (p.volMeasured ? p.weight : 0), 0));
  readonly beta = computed(() => this.positions().reduce((n, p) => n + p.weight * p.beta, 0));
  readonly pricedAt = computed(() => Math.min(...this.positions().map((p) => p.priceAt)));

  /** Dates that touch this portfolio: its own stocks first, then what moves everything */
  readonly mine = computed(() => {
    const held = new Set(this.holdings().map((h) => h.symbol));
    for (const w of this.watchlist()) held.add(w.symbol);
    return this.events().filter((e) => !e.symbol || held.has(e.symbol));
  });
  /** Stocks that a fund here holds too */
  readonly overlap = computed(() => {
    const funds = this.positions().filter((p) => INSIDE[p.holding.symbol]);
    const inside = new Set(funds.flatMap((p) => INSIDE[p.holding.symbol]));
    return { funds, stocks: this.positions().filter((p) => p.holding.kind === 'stock' && inside.has(p.holding.symbol)) };
  });
  readonly ringing = computed(() => this.alerts().filter((a) => {
    const p = this.positions().find((x) => x.holding.symbol === a.symbol);
    return !!p && (a.direction === 'above' ? p.price >= a.price_gbp : p.price <= a.price_gbp);
  }));

  position = (symbol: string) => this.positions().find((p) => p.holding.symbol === symbol) ?? null;

  /** Once per visit: is somebody signed in? */
  start(): Promise<void> {
    return (this.started ??= (async () => {
      if (!this.api.hasSession()) { void this.feed.openFront(); return; }
      try {
        const member = await this.api.member();
        if (member) { this.member.set(member); this.mode.set('member'); await this.load(); }
        else void this.feed.openFront();
      } catch { this.problem.set('Your account couldn’t be loaded. Check your connection and reload the page.'); void this.feed.openFront(); }
    })());
  }
  private async file<T>(name: string): Promise<T[]> {
    try { const r = await fetch('data/' + name); return r.ok ? await r.json() : []; } catch { return []; }
  }
  async demo(): Promise<void> {
    if (this.mode() === 'demo') return;
    this.dates.set(await this.file<MarketEvent>('events.json'));
    this.holdings.set(DEMO_HOLDINGS);
    this.watchlist.set([{ symbol: 'MSFT', name: 'Microsoft' }]);
    this.alerts.set([]);
    this.mode.set('demo');
  }
  async load(): Promise<void> {
    this.loading.set(true);
    this.problem.set('');
    void this.feed.open();
    try {
      const [general, own, holdings, watchlist, alerts] = await Promise.all([
        this.file<MarketEvent>('events.json'), this.api.events(), this.api.holdings(), this.api.watchlist(), this.api.alerts(),
      ]);
      const ids = new Set(own.map((e) => e.id));
      this.dates.set([...own, ...general.filter((e) => !ids.has(e.id))]);
      this.holdings.set(holdings);
      this.watchlist.set(watchlist);
      this.alerts.set(alerts);
      void this.refresh();
    } catch { this.problem.set('Your shares couldn’t be loaded. Check your connection and try again.'); }
    finally { this.loading.set(false); }
  }
  /** Prices come after the page: it works with the last known ones until then */
  async refresh(): Promise<void> {
    if (this.mode() !== 'member' || !this.holdings().length) return;
    try { this.market.set(await this.api.overview(this.holdings())); } catch { /* the last known prices stay, with their date */ }
  }

  private async change(local: () => void, remote: () => Promise<unknown>): Promise<void> {
    if (this.mode() !== 'member') { local(); return; }
    await remote();
    await this.load();
    void this.feed.collect();
  }
  save(list: HoldingInput[]): Promise<void> {
    return this.change(
      () => this.holdings.update((old) => {
        const map = new Map(old.map((h) => [h.symbol, h]));
        for (const h of list) map.set(h.symbol, { ...h, id: map.get(h.symbol)?.id ?? 'demo-' + h.symbol });
        return [...map.values()];
      }),
      () => this.api.saveHoldings(list),
    );
  }
  async note(h: Holding, note: string): Promise<void> {
    if (this.mode() === 'member') await this.api.updateHolding(h.id, { note });
    this.holdings.update((list) => list.map((x) => (x.id === h.id ? { ...x, note } : x)));
  }
  remove(h: Holding): Promise<void> {
    return this.change(() => this.holdings.update((l) => l.filter((x) => x.id !== h.id)), () => this.api.removeHolding(h.id));
  }
  async watch(w: Watch): Promise<void> {
    if (this.mode() === 'member') await this.api.watch(w);
    this.watchlist.update((l) => (l.some((x) => x.symbol === w.symbol) ? l : [...l, w]));
    if (this.mode() === 'member') void this.feed.collect();
  }
  async unwatch(symbol: string): Promise<void> {
    if (this.mode() === 'member') await this.api.unwatch(symbol);
    this.watchlist.update((l) => l.filter((x) => x.symbol !== symbol));
  }
  async addAlert(a: Omit<Alert, 'id'>): Promise<void> {
    if (this.mode() === 'member') { await this.api.addAlert(a); this.alerts.set(await this.api.alerts()); }
    else this.alerts.update((l) => [...l, { ...a, id: 'demo-' + Date.now() }]);
  }
  async removeAlert(id: string): Promise<void> {
    if (this.mode() === 'member') await this.api.removeAlert(id);
    this.alerts.update((l) => l.filter((a) => a.id !== id));
  }
  async isaPaid(amount: number): Promise<void> {
    const m = this.member();
    if (m) { await this.api.setIsaPaid(m.user_id, amount); this.member.set({ ...m, isa_paid: amount }); }
  }
  async signIn(email: string, password: string): Promise<void> {
    await this.api.signIn(email, password);
    const member = await this.api.member();
    if (!member) { await this.api.signOut(); throw new Error('This account isn’t approved yet. Ask for an invite.'); }
    this.market.set(null);
    this.member.set(member);
    this.mode.set('member');
    await this.load();
  }
  async signOut(): Promise<void> {
    if (this.mode() === 'member') {
      await this.push.turnOff().catch(() => undefined);
      await this.api.signOut();
    }
    for (const s of [this.holdings, this.watchlist, this.alerts]) (s as { set(v: never[]): void }).set([]);
    this.feed.close();
    this.market.set(null);
    this.member.set(null);
    this.mode.set('visitor');
  }
}

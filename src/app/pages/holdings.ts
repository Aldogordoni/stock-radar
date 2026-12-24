import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { form, FormField, maxLength, min, pattern, required, submit } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { daysUntil, gbp, gbpChange, gbpWhole, pct, pctChange, qty } from '../core/format';
import { Holding, Kind, Market, Position } from '../core/models';
import { usualMove } from '../core/outlook';
import { Store } from '../core/store';
import { Imported, readTrading212 } from '../core/trading212';

const ALLOWANCE = 20_000;
const EMPTY = { symbol: '', name: '', kind: 'stock' as Kind, market: 'US' as Market, quantity: 0, cost: 0, value: 0 };

@Component({
  selector: 'app-holdings',
  imports: [FormField, RouterLink],
  template: `
    <section class="section wrap">
      <div class="head">
        <div>
          <h1>{{ store.positions().length ? money(store.total()) + ' in ' + store.positions().length + ' holdings' : 'Your holdings' }}</h1>
          @if (store.positions().length) { <p class="lede num"><span [class.rise]="store.gain() > 0" [class.fall]="store.gain() < 0">{{ change(store.gain()) }}</span> on {{ money(store.cost()) }} paid</p> }
        </div>
        <div class="acts">
          <button type="button" class="btn main" (click)="edit(null)">Add a holding</button>
          <button type="button" class="btn" (click)="picker.click()">Import from Trading 212</button>
          <input #picker type="file" accept=".csv,text/csv" hidden (change)="read(picker)" />
        </div>
      </div>
      @if (message()) { <p class="note" role="status">{{ message() }}</p> }

      @if (found().length) {
        <div class="found">
          <h2>{{ found().length }} open holdings in your file</h2>
          <p class="soft">Saving replaces the shares and cost of holdings with the same symbol. Others stay as they are.</p>
          <ul>@for (h of found(); track h.symbol) { <li><span class="sym">{{ h.symbol }}</span><span>{{ h.name }}</span><span class="num">{{ shares(h.quantity) }}</span><span class="num">{{ exact(h.cost_gbp) }}</span></li> }</ul>
          <p class="acts"><button type="button" class="btn main" [disabled]="busy()" (click)="saveImport()">Save these holdings</button><button type="button" class="btn" (click)="found.set([])">Cancel</button></p>
        </div>
      }

      <ul class="list">
        @for (p of store.positions(); track p.holding.id) {
          <li>
            <a class="open" [routerLink]="['/stock', p.holding.symbol]">
              <span class="sym">{{ p.holding.symbol }}</span>
              <span class="name"><strong>{{ p.holding.name || p.holding.symbol }}</strong><span class="small soft num">{{ shares(p.holding.quantity) }} shares, {{ share(p.weight) }}<span class="wordy"> of your money</span></span></span>
              <span class="value num"><strong>{{ exact(p.value) }}</strong><span class="small" [class.rise]="p.gain > 0" [class.fall]="p.gain < 0">{{ change(p.gain) }} ({{ percent(p.gainPct) }})</span></span>
              <span class="usual num"><strong>±{{ share(month(p)) }}</strong><span class="small soft">usual month</span></span>
            </a>
            <button type="button" class="btn plain" (click)="edit(p.holding)" [attr.aria-label]="'Edit ' + p.holding.symbol">Edit</button>
          </li>
        } @empty { @if (!store.loading()) { <li class="empty soft">Nothing here yet. In Trading 212, open History, tap the export icon, include orders from your first buy until today, and import the file here.</li> } }
      </ul>
    </section>

    <section class="section wrap two">
      <div>
        <h2>ISA allowance</h2>
        <p class="lede">You can pay {{ money(allowance) }} into ISAs this tax year, across all of them together. It ends on 5 April, in {{ isaDays }} days.</p>
        @if (store.member(); as m) {
          <p class="paid"><strong class="num">{{ money(left()) }}</strong> left to use</p>
          <div class="bar" role="img" [attr.aria-label]="share(m.isa_paid / allowance) + ' of the allowance used'"><i [style.width.%]="usedShare()"></i></div>
          <label class="field"><span>Paid in since 6 April (£)</span>
            <input type="number" inputmode="decimal" min="0" step="1" autocomplete="off" [value]="m.isa_paid" (change)="paid(+$any($event.target).value)" /></label>
        } @else { <p class="soft">Sign in to keep track of what you have paid in.</p> }
      </div>
      <div>
        <h2>Watching</h2>
        <p class="lede">Shares you don’t own but follow. Their dates and news show up too.</p>
        <form class="add" (submit)="watch($event)"><label class="sr" for="w">Symbol to watch</label><input id="w" class="box" name="symbol" #w placeholder="MSFT…" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" /><button class="btn">Watch</button></form>
        <ul class="watch">@for (x of store.watchlist(); track x.symbol) { <li><span class="sym other">{{ x.symbol }}</span><span>{{ x.name }}</span><button type="button" class="btn plain" (click)="unwatch(x.symbol)" [attr.aria-label]="'Stop watching ' + x.symbol">Remove</button></li> }</ul>
      </div>
    </section>

    <dialog #box aria-labelledby="dt" (close)="open.set(null)">
      <form (submit)="save($event)" novalidate>
        <h2 id="dt">{{ open() ? 'Edit ' + open()!.symbol : 'Add a holding' }}</h2>
        @if (!open()) {
          <label class="field"><span>Symbol</span><input [formField]="f.symbol" placeholder="AAPL…" autocomplete="off" autocapitalize="characters" spellcheck="false" />
            @if (f.symbol().touched() && f.symbol().invalid()) { <span class="error">{{ f.symbol().errors()[0].message }}</span> }</label>
        }
        <label class="field"><span>Name</span><input [formField]="f.name" autocomplete="off" /></label>
        <div class="pair">
          <label class="field"><span>Type</span><select [formField]="f.kind"><option value="stock">Company</option><option value="fund">Fund or ETF</option></select></label>
          <label class="field"><span>Listed in</span><select [formField]="f.market"><option value="US">United States</option><option value="LSE">London</option><option value="EU">Europe</option></select></label>
        </div>
        <label class="field"><span>Shares</span><input type="number" inputmode="decimal" step="any" [formField]="f.quantity" autocomplete="off" />
          @if (f.quantity().touched() && f.quantity().invalid()) { <span class="error">{{ f.quantity().errors()[0].message }}</span> }</label>
        <div class="pair">
          <label class="field"><span>Paid in total (£)</span><input type="number" inputmode="decimal" step="any" [formField]="f.cost" autocomplete="off" /></label>
          <label class="field"><span>Worth now (£)</span><input type="number" inputmode="decimal" step="any" [formField]="f.value" autocomplete="off" /></label>
        </div>
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        <div class="acts end">
          @if (open()) { <button type="button" class="btn plain fall" (click)="remove()">{{ sure() ? 'Tap again to delete' : 'Delete' }}</button> }
          <button type="button" class="btn" (click)="box.close()">Cancel</button>
          <button class="btn main" [disabled]="busy()">Save holding</button>
        </div>
      </form>
    </dialog>
  `,
  styles: `
    .acts { display: flex; flex-wrap: wrap; gap: 10px; }
    .note { background: var(--well); border-radius: 10px; padding: 12px 16px; margin-bottom: 16px; }
    .found { background: var(--well); border-radius: var(--radius); padding: 20px; margin-bottom: 24px; }
    .found ul { margin: 14px 0; }
    .found li { display: grid; grid-template-columns: 68px 1fr auto; gap: 4px 14px; padding: 8px 0; border-top: 1px solid var(--line); }
    .found li > :nth-child(4) { grid-column: 3; }
    .list li { display: flex; align-items: center; gap: 6px; border-top: 1px solid var(--line); }
    .list li:last-child { border-bottom: 1px solid var(--line); }
    .list .empty { padding: 20px 0; }
    .open { flex: 1; display: grid; grid-template-columns: 68px minmax(0, 1fr) auto; gap: 4px 14px; align-items: center; padding: 13px 0; color: inherit; text-decoration: none; }
    .wordy { display: none; }
    .open:hover strong { text-decoration: underline; text-underline-offset: 3px; }
    .name, .value, .usual { display: grid; line-height: 1.35; }
    .value { text-align: right; }
    .usual { display: none; text-align: right; }
    .two { display: grid; gap: 44px 64px; }
    .paid { margin: 14px 0 8px; font-size: 19px; }
    .paid strong { font-size: 28px; }
    .bar { height: 14px; background: var(--line); border-radius: 7px; overflow: hidden; max-width: 460px; }
    .bar i { display: block; height: 100%; background: #2f929a; }
    .field { max-width: 460px; }
    .two .field { margin-top: 18px; }
    .add { display: flex; gap: 10px; margin: 16px 0 8px; max-width: 460px; }
    .watch li { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 14px; border-top: 1px solid var(--line); padding: 4px 0; max-width: 460px; }
    dialog { width: min(520px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); overflow: auto; overscroll-behavior: contain; border: 0; border-radius: 18px; padding: 24px; background: var(--paper); color: var(--ink); }
    dialog::backdrop { background: #04191bb3; }
    dialog form { display: grid; gap: 16px; }
    dialog .field { max-width: none; }
    .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .end { justify-content: flex-end; }
    .end .fall { margin-right: auto; color: var(--fall); }
    @media (max-width: 480px) { .open { grid-template-columns: minmax(0, 1fr) auto; } .open .sym { display: none; } }
    @media (min-width: 860px) {
      .two { grid-template-columns: 1fr 1fr; }
      .open { grid-template-columns: 68px minmax(0, 1fr) 190px 130px; }
      .usual { display: grid; }
      .wordy { display: inline; }
    }
  `,
})
export class Holdings {
  protected readonly store = inject(Store);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('box');
  protected readonly open = signal<Holding | null>(null);
  protected readonly busy = signal(false);
  protected readonly sure = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly found = signal<Imported[]>([]);
  protected readonly money = gbpWhole;
  protected readonly exact = gbp;
  protected readonly change = gbpChange;
  protected readonly share = pct;
  protected readonly percent = pctChange;
  protected readonly shares = qty;
  protected readonly allowance = ALLOWANCE;
  protected readonly isaDays = (() => { const n = new Date(), y = n > new Date(n.getFullYear(), 3, 5, 23, 59) ? n.getFullYear() + 1 : n.getFullYear(); return daysUntil(`${y}-04-05`); })();
  protected readonly left = computed(() => Math.max(0, ALLOWANCE - (this.store.member()?.isa_paid ?? 0)));
  protected readonly usedShare = computed(() => Math.min(100, ((this.store.member()?.isa_paid ?? 0) / ALLOWANCE) * 100));
  protected readonly month = (p: Position) => usualMove(p.vol, 30);

  private readonly model = signal({ ...EMPTY });
  protected readonly f = form(this.model, (p) => {
    required(p.symbol, { message: 'Enter the ticker symbol, such as AAPL.' });
    pattern(p.symbol, /^\s*[A-Za-z0-9][A-Za-z0-9.\-]{0,11}\s*$/, { message: 'Use letters, digits, dots or dashes only.' });
    maxLength(p.name, 80);
    min(p.quantity, 0.00000001, { message: 'Enter how many shares you hold.' });
    min(p.cost, 0);
    min(p.value, 0);
  });

  protected edit(h: Holding | null): void {
    const p = h && this.store.position(h.symbol);
    this.open.set(h);
    this.sure.set(false);
    this.error.set('');
    this.f().reset(h && p ? { symbol: h.symbol, name: h.name, kind: h.kind, market: h.market, quantity: h.quantity, cost: h.cost_gbp, value: +p.value.toFixed(2) } : { ...EMPTY });
    this.dialog().nativeElement.showModal();
  }
  protected save(e: Event): void {
    e.preventDefault();
    void submit(this.f, async () => {
      const v = this.model(), old = this.open();
      this.busy.set(true);
      this.error.set('');
      try {
        await this.store.save([{
          symbol: v.symbol.trim().toUpperCase(), name: v.name.trim(), kind: v.kind, market: v.market, quantity: +v.quantity, cost_gbp: +(+v.cost || 0).toFixed(2),
          last_price_gbp: +((+v.value || +v.cost || 0) / +v.quantity).toFixed(6), last_price_at: new Date().toISOString(), note: old?.note ?? '',
        }]);
        this.dialog().nativeElement.close();
      } catch { this.error.set('This wasn’t saved. Check your connection and try again.'); }
      this.busy.set(false);
    });
  }
  protected async remove(): Promise<void> {
    const h = this.open();
    if (!h) return;
    if (!this.sure()) { this.sure.set(true); return; }
    try { await this.store.remove(h); this.dialog().nativeElement.close(); } catch { this.error.set('This wasn’t deleted. Try again.'); }
  }
  protected async read(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 10_000_000) { this.message.set('That file is larger than 10 MB. Export a shorter range.'); return; }
    const { holdings, problem } = readTrading212(await file.text());
    this.found.set(holdings);
    this.message.set(problem);
  }
  protected async saveImport(): Promise<void> {
    this.busy.set(true);
    const now = new Date().toISOString();
    try {
      await this.store.save(this.found().map((h) => {
        const old = this.store.holdings().find((x) => x.symbol === h.symbol);
        return { ...h, name: h.name.slice(0, 80), last_price_gbp: old?.last_price_gbp || h.last_price_gbp, last_price_at: old?.last_price_at ?? now, note: old?.note ?? '' };
      }));
      this.message.set(`${this.found().length} holdings saved.`);
      this.found.set([]);
    } catch { this.message.set('The holdings weren’t saved. Check your connection and try again.'); }
    this.busy.set(false);
  }
  protected async paid(amount: number): Promise<void> {
    if (!(amount >= 0) || amount > 1_000_000) return;
    try { await this.store.isaPaid(Math.round(amount * 100) / 100); } catch { this.message.set('The ISA amount wasn’t saved. Try again.'); }
  }
  protected async watch(e: Event): Promise<void> {
    e.preventDefault();
    const input = (e.target as HTMLFormElement).elements.namedItem('symbol') as HTMLInputElement, symbol = input.value.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9.\-]{0,11}$/.test(symbol)) { input.focus(); return; }
    try { await this.store.watch({ symbol, name: '' }); input.value = ''; } catch { this.message.set(`${symbol} wasn’t saved. Try again.`); }
  }
  protected async unwatch(symbol: string): Promise<void> {
    try { await this.store.unwatch(symbol); } catch { this.message.set(`${symbol} is still on your list. Try again.`); }
  }
}

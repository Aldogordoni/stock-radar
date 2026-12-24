import { Component, computed, inject, resource, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api } from '../core/api';
import { saveFile } from '../core/calendar-file';
import { stampText } from '../core/format';
import { Store } from '../core/store';

@Component({
  selector: 'app-account',
  template: `
    <section class="section wrap">
      <h1>Account</h1>
      <p class="lede">Signed in as {{ store.member()?.email }}</p>
      <p class="acts"><button type="button" class="btn" (click)="backup()">Download my data</button><button type="button" class="btn" (click)="out()">Sign out</button></p>
    </section>
    @if (store.member()?.role === 'admin') {
      <section class="section wrap">
        <h2>People</h2>
        <p class="lede">Approve an email and pass the code on yourself. Each person sees only their own portfolio, and you can’t see theirs. A code also lets someone set a new password.</p>
        <form (submit)="invite($event)"><label class="sr" for="em">Email to approve</label><input id="em" name="email" type="email" class="box" placeholder="name@example.com…" autocomplete="off" spellcheck="false" autocapitalize="none" /><button class="btn main" [disabled]="busy()">Create code</button></form>
        @if (code(); as c) { <p class="code" role="status">Code for {{ c.email }}: <strong translate="no">{{ c.code }}</strong> It works once, for 7 days, and is not shown again.</p> }
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        <ul>
          @for (m of members(); track m.email) { <li><span>{{ m.email }}</span><span class="soft">{{ m.role === 'admin' ? 'Admin' : 'Member' }}</span></li> }
          @for (i of invites(); track i.email) { <li><span>{{ i.email }}</span><span class="soft">Code open until {{ stamp(i.expires_at) }}</span><button type="button" class="btn plain" (click)="cancel(i.email)">Cancel</button></li> }
        </ul>
      </section>
    }
  `,
  styles: `
    .acts { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 20px; }
    form { display: flex; flex-wrap: wrap; gap: 10px; margin: 18px 0; max-width: 560px; }
    form input { flex: 1 1 240px; }
    .code { background: var(--well); border-radius: 10px; padding: 14px 18px; margin-bottom: 14px; }
    .code strong { display: block; font-size: 24px; letter-spacing: 0.04em; user-select: all; }
    li { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 18px; min-height: 52px; border-top: 1px solid var(--line); }
    li > :first-child { flex: 1; overflow-wrap: anywhere; }
  `,
})
export class Account {
  protected readonly store = inject(Store);
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly code = signal<{ email: string; code: string } | null>(null);
  protected readonly stamp = stampText;
  private readonly people = resource({ params: () => (this.store.member()?.role === 'admin' ? true : undefined), loader: () => this.api.people() });
  protected readonly members = computed(() => (this.people.hasValue() ? this.people.value().members : []));
  protected readonly invites = computed(() => (this.people.hasValue() ? this.people.value().invites : []));

  protected async invite(e: Event): Promise<void> {
    e.preventDefault();
    const input = (e.target as HTMLFormElement).elements.namedItem('email') as HTMLInputElement;
    this.busy.set(true);
    this.error.set('');
    this.code.set(null);
    try { this.code.set(await this.api.invite(input.value)); input.value = ''; this.people.reload(); } catch (x) { this.error.set((x as Error).message); }
    this.busy.set(false);
  }
  protected async cancel(email: string): Promise<void> {
    try { await this.api.cancelInvite(email); this.people.reload(); } catch (x) { this.error.set((x as Error).message); }
  }
  protected backup(): void {
    const { holdings, watchlist, alerts } = this.store;
    saveFile('stock-radar-backup.json', 'application/json', JSON.stringify({ saved: new Date().toISOString(), holdings: holdings(), watchlist: watchlist(), alerts: alerts() }, null, 1));
  }
  protected async out(): Promise<void> {
    await this.store.signOut();
    await this.router.navigateByUrl('/');
  }
}

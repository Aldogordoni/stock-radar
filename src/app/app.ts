import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { Store } from './core/store';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <a class="skip" href="#main" (click)="skip($event)">Skip to content</a>
    <header>
      <div class="wrap bar">
        <a class="brand" routerLink="/" translate="no">
          <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="M4 16 28 4v24z" fill="#2f929a" /><path d="M4 16 28 10v12z" fill="#eef7f5" /><circle cx="20" cy="16" r="3.4" fill="#f4cd6e" /></svg>
          Stock Radar
        </a>
        <nav aria-label="Main">
            @for (p of pages(); track p.path) {
              <a [routerLink]="p.path" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: p.path === '/' }" ariaCurrentWhenActive="page">
                <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path [attr.d]="p.icon" /></svg>{{ p.name }}
              </a>
            }
        </nav>
        <div class="end">
          @if (store.mode() === 'member') { <a routerLink="/alerts" class="bell" aria-label="Notifications"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21.5h4" /></svg></a> <a routerLink="/account" class="quiet">Account</a> }
          @else { <a routerLink="/sign-in" class="quiet">Sign in</a> }
        </div>
      </div>
    </header>
    @if (store.mode() === 'demo') {
      <p class="demo"><span class="wrap">You are looking around with sample shares. Nothing is saved. <a routerLink="/join">Join with an invite</a></span></p>
    }
    @if (store.problem()) { <p class="demo" role="alert"><span class="wrap">{{ store.problem() }}</span></p> }
    @if (newer()) { <p class="demo" role="status"><span class="wrap">A new version of the site is ready. <button type="button" (click)="reload()">Load it</button></span></p> }
    <main id="main" tabindex="-1"><router-outlet /></main>
    <footer>
      <div class="wrap">
        <p>Stock Radar gives information, not financial advice. The analysis is written by an AI from news reports and can be wrong, so open the source before you act on it. The value of investments can fall as well as rise, and you can get back less than you put in.</p>
        <p><a routerLink="/method">How it works</a></p>
      </div>
    </footer>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-height: 100dvh; }
    .skip { position: absolute; left: 12px; top: -60px; z-index: 30; background: var(--paper); padding: 12px 18px; border-radius: 8px; }
    .skip:focus { top: 12px; }
    header { background: var(--deep); color: var(--on-deep); padding-top: env(safe-area-inset-top); position: sticky; top: 0; z-index: 20; }
    .bar { display: flex; align-items: center; gap: 28px; min-height: 64px; }
    .brand { display: flex; align-items: center; gap: 10px; color: inherit; text-decoration: none; font-weight: 700; font-size: 19px; letter-spacing: -0.01em; min-height: 44px; }
    nav { display: flex; gap: 4px; }
    nav a { display: flex; align-items: center; gap: 7px; color: var(--on-deep-soft); text-decoration: none; padding: 9px 14px; border-radius: 999px; font-weight: 600; font-size: 16px; }
    nav a:hover, nav a.on { color: var(--on-deep); }
    nav a.on { background: #ffffff1f; }
    nav svg { display: none; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
    .end { margin-left: auto; display: flex; align-items: center; gap: 8px; }
    .bell { display: grid; place-items: center; width: 44px; height: 44px; color: var(--on-deep); }
    .bell svg { fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
    .quiet { display: inline-flex; align-items: center; min-height: 44px; color: var(--on-deep); font-weight: 600; font-size: 16px; }
    .demo { background: #f4cd6e; color: #2b2205; font-size: 15px; font-weight: 500; padding-block: 9px; }
    .demo span { display: block; }
    .demo a, .demo button { color: inherit; font-weight: 700; }
    .demo button { border: 0; padding: 0 4px; background: none; text-decoration: underline; text-underline-offset: 3px; }
    main { flex: 1; min-height: 100dvh; }
    main:focus { outline: none; }
    footer { background: var(--well); padding-block: 28px; margin-top: auto; font-size: 15px; color: var(--soft); }
    footer .wrap { display: grid; gap: 8px; }
    footer p { max-width: 80ch; }
    header :focus-visible { outline-color: var(--pin); }
    @media (max-width: 719px) {
      :host { padding-bottom: 0; }
      .bar { min-height: 56px; }
      nav { position: fixed; inset: auto 0 0; z-index: 20; background: var(--deep); justify-content: space-around; gap: 0; padding: 6px max(6px, env(safe-area-inset-left)) calc(6px + env(safe-area-inset-bottom)); }
      nav a { flex: 1; flex-direction: column; gap: 2px; font-size: 13px; padding: 6px 2px; border-radius: 10px; }
      nav svg { display: block; }
      footer { padding-bottom: calc(96px + env(safe-area-inset-bottom)); }
    }
  `,
})
export class App {
  protected readonly store = inject(Store);
  private readonly all = [
    { path: '/', name: 'Today', icon: 'M4 5h16v14H4zM8 9h8M8 13h8M8 16h4', open: true },
    { path: '/live', name: 'Live', icon: 'M3 12h4l3-7 4 14 3-7h4', open: true },
    { path: '/shares', name: 'Shares', icon: 'M5 20V10M12 20V4M19 20v-7', open: false },
    { path: '/dates', name: 'Dates', icon: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', open: false },
  ];
  /** Shares and dates need somebody's list */
  protected readonly pages = computed(() => this.all.filter((p) => p.open || this.store.mode() !== 'visitor'));
  protected readonly newer = signal(false);
  protected reload = () => location.reload();

  constructor() {
    void this.store.start();
    // The browser keeps the site for offline use, so a new version first arrives in the background.
    // Out of sight it loads at once. In sight the reader decides
    const update = inject(SwUpdate);
    update.versionUpdates.subscribe((e) => {
      if (e.type !== 'VERSION_READY') return;
      if (document.hidden) location.reload(); else this.newer.set(true);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if (this.newer()) location.reload(); }
      else if (update.isEnabled) void update.checkForUpdate().catch(() => false);
    });
    // A new page starts at its heading for people who use a screen reader or the keyboard
    let first = true;
    inject(Router).events.subscribe((e) => {
      if (!(e instanceof NavigationEnd)) return;
      if (!first) document.getElementById('main')?.focus({ preventScroll: true });
      first = false;
    });
  }
  protected skip(e: Event): void {
    e.preventDefault();
    document.getElementById('main')?.focus();
  }
}

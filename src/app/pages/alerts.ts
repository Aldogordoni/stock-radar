import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ago, safeUrl } from '../core/format';
import { PushSettings } from '../core/models';
import { Push } from '../core/push';

@Component({
  selector: 'app-alerts',
  imports: [RouterLink],
  template: `
    <section class="section wrap">
      <h1>{{ push.on() ? 'Notifications are on' : 'Get the big news on your phone' }}</h1>
      <p class="lede">An alert when something important happens to your shares or the markets, and one summary a day.</p>

      @switch (push.state()) {
        @case ('install') {
          <div class="box-in"><h2>Add the site to your Home Screen first</h2>
            <p>iPhones send notifications only for sites that are on the Home Screen.</p>
            <ol><li>Open this page in Safari and tap Share.</li><li>Choose “Add to Home Screen”, then Add.</li><li>Open Stock Radar from its new icon and sign in there.</li><li>Tap the bell at the top, then “Turn on notifications”.</li></ol></div>
        }
        @case ('blocked') { <p class="box-in">Notifications are blocked for this site. Allow them for Stock Radar in your phone’s or browser’s settings, then open this page again.</p> }
        @case ('unsupported') { <p class="box-in">This browser can’t receive notifications. On an iPhone, open the site in Safari and add it to your Home Screen.</p> }
        @case ('off') { <p class="act"><button type="button" class="btn main" [disabled]="busy()" (click)="on()">{{ busy() ? 'Turning on…' : 'Turn on notifications' }}</button></p> }
        @case ('on') { <p class="act"><button type="button" class="btn" [disabled]="busy()" (click)="test()">Send a test</button><button type="button" class="btn" [disabled]="busy()" (click)="off()">Turn off on this device</button></p> }
        @default { <p class="soft">{{ problem() ? '' : 'Checking this device…' }}</p> }
      }
      @if (said()) { <p class="said" role="status">{{ said() }}</p> }
      @if (problem()) { <p class="error" role="alert">{{ problem() }}</p> }
    </section>

    @if (push.loaded()) {
      <section class="section wrap">
        <h2>What you get</h2>
        <div class="set">
          <label class="field"><span>News alerts</span>
            <select class="box" (change)="save({ level: $any($event.target).value })">
              @for (l of levels; track l.id) { <option [value]="l.id" [selected]="l.id === s().level">{{ l.name }}</option> }
            </select></label>
          <label class="check"><input type="checkbox" [checked]="s().quiet" (change)="save({ quiet: $any($event.target).checked })" /> No alerts from 23:00 to 07:00</label>
          <label class="field"><span>Daily summary</span>
            <select class="box" (change)="day($any($event.target).value)">
              <option value="off" [selected]="!s().digest">Off</option>
              @for (t of times; track t.at) { <option [value]="t.at" [selected]="s().digest && t.at === s().digest_at">At {{ t.name }}</option> }
            </select></label>
        </div>
        <p class="soft small">Times are UK time. News is checked every 10 minutes, so an alert follows the story by some minutes.</p>
      </section>
      <section class="section wrap">
        <h2>Sent in the last 30 days</h2>
        <ul>
          @for (n of notices(); track n.id) {
            <li>
              <h3>{{ n.title }}</h3>
              <p class="meta"><span>{{ n.age }}</span>@if (n.kind === 'summary') { <span>Daily summary</span> } @else if (n.level === 3) { <strong>Very important</strong> }@if (n.symbol) { <a class="sym" [routerLink]="['/stock', n.symbol]">{{ n.symbol }}</a> }</p>
              @if (n.body) { <p class="body">{{ n.body }}</p> }
              @if (n.kind === 'news') { <p class="links">@for (l of n.links; track l.url) { <a [href]="l.url" target="_blank" rel="noopener">{{ l.source }}</a> }</p> }
              @else { <details><summary>Open the stories</summary><ol>@for (l of n.links; track l.url) { <li><a [href]="l.url" target="_blank" rel="noopener">{{ l.source }}</a></li> }</ol></details> }
            </li>
          } @empty { <li class="soft">Nothing yet. Alerts and summaries stay here, so you can read them again.</li> }
        </ul>
      </section>
    }
  `,
  styles: `
    .act { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 20px; }
    .box-in { background: var(--well); border-radius: 12px; padding: 18px 20px; margin-top: 20px; max-width: 640px; }
    .box-in h2 { font-size: 20px; } .box-in p { margin-top: 6px; }
    .box-in ol { list-style: decimal; padding-left: 22px; margin-top: 10px; display: grid; gap: 6px; }
    .said { margin-top: 14px; font-weight: 600; color: var(--rise); }
    .error { margin-top: 14px; }
    .set { display: grid; gap: 16px; max-width: 420px; margin: 16px 0 12px; }
    .check { display: flex; align-items: center; gap: 12px; min-height: 44px; }
    .check input { width: 22px; height: 22px; accent-color: #0b6f79; margin: 0; }
    ul { margin-top: 12px; }
    ul > li { padding: 16px 0; border-top: 1px solid var(--line); display: grid; gap: 6px; max-width: 74ch; }
    h3 { font-size: 19px; line-height: 1.28; }
    .meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; font-size: 15px; color: var(--soft); }
    .meta strong { color: var(--ink); } .meta .sym { min-width: 0; padding: 1px 7px; position: relative; } .meta .sym::after { content: ''; position: absolute; inset: -9px -3px; }
    .body { white-space: pre-line; }
    .links { display: flex; flex-wrap: wrap; gap: 0 18px; } .links a { min-height: 36px; display: inline-flex; align-items: center; font-weight: 600; font-size: 16px; }
    summary { cursor: pointer; min-height: 40px; display: flex; align-items: center; color: var(--sea); font-weight: 600; font-size: 16px; width: fit-content; }
    details ol { list-style: decimal; padding-left: 22px; display: grid; gap: 8px; }
  `,
})
export class Alerts {
  protected readonly push = inject(Push);
  protected readonly busy = signal(false);
  protected readonly said = signal('');
  protected readonly problem = signal('');
  protected readonly s = this.push.settings;
  protected readonly levels = [{ id: 'all', name: 'Important and interesting news' }, { id: 'biggest', name: 'Only the biggest news' }, { id: 'none', name: 'None' }];
  protected readonly times = Array.from({ length: 34 }, (_, i) => 360 + i * 30).map((at) => ({ at, name: `${String(Math.floor(at / 60)).padStart(2, '0')}:${at % 60 ? '30' : '00'}` }));
  protected readonly notices = computed(() => this.push.notices().map((n) => ({ ...n, age: ago(n.at), links: n.links.filter((l) => safeUrl(l.url)) })));

  constructor() {
    this.push.open().catch(() => this.problem.set('Your notification settings couldn’t be loaded. Check your connection and reload the page.'));
  }
  private async run(what: () => Promise<unknown>, done: string): Promise<void> {
    this.busy.set(true);
    this.said.set('');
    this.problem.set('');
    try { await what(); this.said.set(done); } catch (e) { this.problem.set((e as Error).message); }
    this.busy.set(false);
  }
  protected on = () => this.run(() => this.push.turnOn(), 'Turned on. A test notification is on its way.');
  protected off = () => this.run(() => this.push.turnOff(), 'Turned off on this device.');
  protected test = () => this.run(() => this.push.test(), 'Sent. It should arrive within a minute.');
  protected save = (part: Partial<PushSettings>) => this.run(() => this.push.save(part), 'Saved.');
  protected day = (v: string) => this.save(v === 'off' ? { digest: false } : { digest: true, digest_at: +v });
}

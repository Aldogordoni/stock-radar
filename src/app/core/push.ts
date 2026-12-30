import { computed, inject, Service, signal } from '@angular/core';
import { SwPush } from '@angular/service-worker';
import { firstValueFrom, race, timer } from 'rxjs';
import { map } from 'rxjs/operators';
import { Api } from './api';
import { Notice, PushSettings } from './models';

export type PushState = 'checking' | 'install' | 'unsupported' | 'blocked' | 'off' | 'on';
const PLAIN: PushSettings = { level: 'all', quiet: true, digest: true, digest_at: 450 };

/** Notifications on this device. iPhones allow them only for a site on the Home Screen */
@Service()
export class Push {
  private readonly api = inject(Api);
  private readonly sw = inject(SwPush);
  private key = '';
  readonly state = signal<PushState>('checking');
  readonly settings = signal<PushSettings>(PLAIN);
  readonly notices = signal<Notice[]>([]);
  readonly loaded = signal(false);
  readonly on = computed(() => this.state() === 'on');

  private supported(): PushState | null {
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);
    const placed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
    if (apple && !placed) return 'install';
    if (!('PushManager' in window) || !('Notification' in window) || !this.sw.isEnabled) return 'unsupported';
    return Notification.permission === 'denied' ? 'blocked' : null;
  }
  private current = () => firstValueFrom(race(this.sw.subscription, timer(4000).pipe(map(() => null))));

  /** The settings and past alerts, and whether this very device gets them */
  async open(): Promise<void> {
    const [settings, notices, endpoints] = await Promise.all([this.api.pushSettings(), this.api.notices(), this.api.pushEndpoints()]);
    this.settings.set(settings ?? PLAIN);
    this.notices.set(notices);
    this.loaded.set(true);
    const no = this.supported();
    if (no) { this.state.set(no); return; }
    // Asked for now, as the browser wants the question right after the tap
    this.key ||= await this.api.pushKey();
    const sub = await this.current();
    if (sub && !endpoints.includes(sub.endpoint)) { await this.api.addDevice(sub.toJSON()); }
    this.state.set(sub ? 'on' : 'off');
  }
  async turnOn(): Promise<void> {
    let sub: PushSubscription;
    // The question comes first: iPhones show it only straight after the tap
    if (Notification.permission === 'default') await Notification.requestPermission();
    try { sub = await this.sw.requestSubscription({ serverPublicKey: this.key }); }
    catch {
      if (Notification.permission === 'denied') this.state.set('blocked');
      throw new Error(Notification.permission === 'granted' ? 'Your browser couldn’t register for notifications. Try again in a minute.' : 'Notifications weren’t allowed, so nothing was turned on.');
    }
    await this.api.addDevice(sub.toJSON());
    this.state.set('on');
    await this.api.testPush();
  }
  async test(): Promise<void> {
    if (!(await this.api.testPush()).sent) throw new Error('The test didn’t get through. Turn notifications off and on again.');
  }
  /** Also at sign-out, so that nobody else at this device sees the alerts */
  async turnOff(): Promise<void> {
    if (!this.sw.isEnabled) return;
    const sub = await this.current();
    if (!sub) return;
    await this.api.forgetDevice(sub.endpoint);
    await this.sw.unsubscribe().catch(() => undefined);
    this.state.set('off');
  }
  async save(part: Partial<PushSettings>): Promise<void> {
    const old = this.settings();
    this.settings.set({ ...old, ...part });
    try { await this.api.savePushSettings(this.settings()); } catch (e) { this.settings.set(old); throw e; }
  }
}

import { Component, inject, signal } from '@angular/core';
import { email, form, FormField, required, submit } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { Store } from '../core/store';

@Component({
  selector: 'app-sign-in',
  imports: [FormField, RouterLink],
  template: `
    <section class="section wrap">
      <h1>Sign in</h1>
      <form (submit)="go($event)" novalidate>
        <label class="field"><span>Email</span><input type="email" [formField]="f.email" autocomplete="username" spellcheck="false" autocapitalize="none" />
          @if (f.email().touched() && f.email().invalid()) { <span class="error">{{ f.email().errors()[0].message }}</span> }</label>
        <label class="field"><span>Password</span><input type="password" [formField]="f.password" autocomplete="current-password" />
          @if (f.password().touched() && f.password().invalid()) { <span class="error">{{ f.password().errors()[0].message }}</span> }</label>
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        <button class="btn main" [disabled]="busy()">{{ busy() ? 'Signing in…' : 'Sign in' }}</button>
      </form>
      <p class="soft">New here, or forgot your password? <a routerLink="/join">Use an invite code</a>, or <a routerLink="/demo">try the sample portfolio</a>.</p>
    </section>
  `,
  styles: `form { display: grid; gap: 18px; max-width: 420px; margin: 24px 0; }`,
})
export class SignIn {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  private readonly model = signal({ email: '', password: '' });
  protected readonly f = form(this.model, (p) => {
    required(p.email, { message: 'Enter your email.' });
    email(p.email, { message: 'Enter a full email address.' });
    required(p.password, { message: 'Enter your password.' });
  });
  protected go(e: Event): void {
    e.preventDefault();
    void submit(this.f, async () => {
      this.busy.set(true);
      this.error.set('');
      try { await this.store.signIn(this.model().email, this.model().password); await this.router.navigateByUrl('/outlook'); }
      catch (x) { this.error.set((x as Error).message); }
      this.busy.set(false);
    });
  }
}

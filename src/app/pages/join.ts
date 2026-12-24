import { Component, inject, signal } from '@angular/core';
import { email, form, FormField, maxLength, minLength, required, submit } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { Store } from '../core/store';

@Component({
  selector: 'app-join',
  imports: [FormField, RouterLink],
  template: `
    <section class="section wrap">
      <h1>Join with your invite</h1>
      <p class="lede">Accounts are for approved people. Use the email that was invited and the code you were given. The same page sets a new password.</p>
      <form (submit)="go($event)" novalidate>
        <label class="field"><span>Email</span><input type="email" [formField]="f.email" autocomplete="username" spellcheck="false" autocapitalize="none" />
          @if (f.email().touched() && f.email().invalid()) { <span class="error">{{ f.email().errors()[0].message }}</span> }</label>
        <label class="field"><span>Invite code</span><input [formField]="f.code" autocomplete="one-time-code" spellcheck="false" autocapitalize="characters" placeholder="ABCD-EFGH-JKLM…" />
          @if (f.code().touched() && f.code().invalid()) { <span class="error">{{ f.code().errors()[0].message }}</span> }</label>
        <label class="field"><span>Choose a password</span><input type="password" [formField]="f.password" autocomplete="new-password" /><small>At least 10 characters</small>
          @if (f.password().touched() && f.password().invalid()) { <span class="error">{{ f.password().errors()[0].message }}</span> }</label>
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        <button class="btn main" [disabled]="busy()">{{ busy() ? 'Joining…' : 'Join' }}</button>
      </form>
      <p class="soft">Already have an account? <a routerLink="/sign-in">Sign in</a></p>
    </section>
  `,
  styles: `form { display: grid; gap: 18px; max-width: 420px; margin: 24px 0; }`,
})
export class Join {
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  private readonly model = signal({ email: '', code: '', password: '' });
  protected readonly f = form(this.model, (p) => {
    required(p.email, { message: 'Enter the email that was invited.' });
    email(p.email, { message: 'Enter a full email address.' });
    required(p.code, { message: 'Enter your invite code.' });
    required(p.password, { message: 'Choose a password.' });
    minLength(p.password, 10, { message: 'Use at least 10 characters.' });
    maxLength(p.password, 72, { message: 'Use 72 characters at most.' });
  });
  protected go(e: Event): void {
    e.preventDefault();
    void submit(this.f, async () => {
      this.busy.set(true);
      this.error.set('');
      const v = this.model();
      try { await this.api.join(v.email, v.code, v.password); await this.store.signIn(v.email, v.password); await this.router.navigateByUrl('/outlook'); }
      catch (x) { this.error.set((x as Error).message); }
      this.busy.set(false);
    });
  }
}

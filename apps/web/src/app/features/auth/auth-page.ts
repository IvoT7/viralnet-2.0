import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import {
  type AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  type ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { Auth } from '../../core/auth/auth';
import { I18n } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/pipes';
import { ToastService } from '../../shared/toast';

/** Cross-field validator: "repeat password" must match (register only). */
export function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const { password, confirm } = group.value as { password: string; confirm: string };
  return confirm && password !== confirm ? { mismatch: true } : null;
}

/** HTTP error → dictionary key with a message the user understands. */
export function authErrorKey(status: number | undefined, mode: 'login' | 'register'): string {
  if (status === 401) return 'auth.errWrong';
  if (status === 409) return 'auth.errTaken';
  if (status === 429) return 'auth.errTooMany';
  if (status === 400) return mode === 'register' ? 'auth.errInvalid' : 'auth.errWrong';
  return 'auth.errServer';
}

/** /login and /register (same page, `mode` comes from the route data). */
@Component({
  selector: 'vn-auth-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './auth-page.html',
  styleUrl: './auth-page.css',
})
export class AuthPage {
  /** From the route's `data` (component input binding). */
  readonly mode = input<'login' | 'register'>('login');
  /** ?returnUrl=/profile — where to go after logging in. */
  readonly returnUrl = input<string>();

  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18n);

  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly isRegister = computed(() => this.mode() === 'register');

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      displayName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(40)]],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
      password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
      confirm: [''],
    },
    { validators: [passwordsMatch] },
  );

  constructor() {
    // The name and "repeat password" fields only count when registering.
    effect(() => {
      const { displayName, confirm } = this.form.controls;
      if (this.isRegister()) {
        displayName.enable();
        confirm.enable();
        confirm.setValidators([Validators.required]);
      } else {
        displayName.disable();
        confirm.disable();
        confirm.clearValidators();
      }
      confirm.updateValueAndValidity();
      this.errorKey.set(null);
    });
  }

  protected showError(name: 'displayName' | 'email' | 'password' | 'confirm'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    const { email, password, displayName } = this.form.getRawValue();
    const request = this.isRegister()
      ? this.auth.register(email.trim(), password, displayName.trim())
      : this.auth.login(email.trim(), password);
    this.busy.set(true);
    this.errorKey.set(null);
    request.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: ({ user }) => {
        this.toast.show(this.i18n.t('auth.welcome', { name: user.displayName }), 'success');
        const target = this.returnUrl();
        // Only go back to our own pages.
        void this.router.navigateByUrl(target?.startsWith('/') && !target.startsWith('//') ? target : '/profile');
      },
      error: (error: { status?: number }) => this.errorKey.set(authErrorKey(error.status, this.mode())),
    });
  }
}

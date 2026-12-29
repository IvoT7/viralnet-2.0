import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize, type Observable } from 'rxjs';
import { Auth } from '../../core/auth/auth';
import { passwordsMatch } from '../../core/auth/password';
import { I18n } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/pipes';
import { ToastService } from '../../shared/toast';
import { minTrimmedLength } from '../../shared/validators';

type Section = 'name' | 'password' | 'delete';

/** HTTP error → dictionary key. 403 = wrong password (a 401 means the login itself is over). */
export function settingsErrorKey(status: number | undefined): string {
  if (status === 403) return 'settings.errPassword';
  if (status === 409) return 'settings.errLastAdmin';
  if (status === 429) return 'auth.errTooMany';
  if (status === 400) return 'auth.errInvalid';
  return 'auth.errServer';
}

/** /profile/settings (authGuard): change your name or password, or delete the account. */
@Component({
  selector: 'vn-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './settings.html',
  styleUrl: './settings.css',
})
export class Settings {
  protected readonly auth = inject(Auth);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18n);

  protected readonly busy = signal(false);
  /** The last error and the form it belongs to. */
  protected readonly error = signal<{ section: Section; key: string } | null>(null);

  protected readonly nameForm = this.fb.group({
    displayName: [this.auth.user()?.displayName ?? '', [Validators.required, minTrimmedLength(2), Validators.maxLength(40)]],
  });
  protected readonly passwordForm = this.fb.group(
    {
      current: ['', Validators.required],
      password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
      confirm: ['', Validators.required],
    },
    { validators: [passwordsMatch] },
  );
  protected readonly deleteForm = this.fb.group({ password: ['', Validators.required] });

  protected rename(): void {
    if (!this.ready(this.nameForm)) return;
    this.send('name', this.auth.rename(this.nameForm.getRawValue().displayName.trim()), () => {
      this.toast.show(this.i18n.t('settings.nameSaved'), 'success');
    });
  }

  protected changePassword(): void {
    if (!this.ready(this.passwordForm)) return;
    const { current, password } = this.passwordForm.getRawValue();
    this.send('password', this.auth.changePassword(current, password), () => {
      this.passwordForm.reset();
      this.toast.show(this.i18n.t('settings.passwordSaved'), 'success');
    });
  }

  protected deleteAccount(): void {
    if (!this.ready(this.deleteForm) || !confirm(this.i18n.t('settings.confirmDelete'))) return;
    this.send('delete', this.auth.deleteAccount(this.deleteForm.getRawValue().password), () => {
      this.toast.show(this.i18n.t('settings.deleted'), 'success');
      void this.router.navigateByUrl('/');
    });
  }

  private ready(form: { markAllAsTouched(): void; invalid: boolean }): boolean {
    form.markAllAsTouched();
    return !form.invalid && !this.busy();
  }

  private send(section: Section, request: Observable<unknown>, done: () => void): void {
    this.busy.set(true);
    this.error.set(null);
    request.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: done,
      error: (error: { status?: number }) => {
        // The password was changed on another device: the interceptor has already logged this one out.
        if (error.status === 401) void this.router.navigate(['/login'], { queryParams: { returnUrl: '/profile/settings' } });
        else this.error.set({ section, key: settingsErrorKey(error.status) });
      },
    });
  }
}

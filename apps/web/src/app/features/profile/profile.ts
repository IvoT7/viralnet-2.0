import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { API_URL } from '../../core/api/api-url';
import { Auth } from '../../core/auth/auth';
import { I18n } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/pipes';
import { ToastService } from '../../shared/toast';
import type { SavedScenario } from '../lab/scenario-api';
import { ScenarioApi } from '../lab/scenario-api';

/** /profile (authGuard): who you are and the scenarios you saved (FR-02). */
@Component({
  selector: 'vn-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe, DatePipe],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class Profile {
  protected readonly auth = inject(Auth);
  private readonly api = inject(ScenarioApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18n);

  /** Signal-based HTTP: loads on start, `.reload()` after a delete. */
  private readonly apiUrl = inject(API_URL);
  protected readonly scenarios = httpResource<SavedScenario[]>(() => `${this.apiUrl}/scenarios/mine`, {
    defaultValue: [],
  });

  protected remove(s: SavedScenario): void {
    this.api.remove(s.id).subscribe({
      next: () => {
        this.toast.show(this.i18n.t('saved.deleted'), 'success');
        this.scenarios.reload();
      },
      error: () => this.toast.show(this.i18n.t('saved.offline'), 'danger'),
    });
  }

  protected logout(): void {
    this.auth.logout();
    this.toast.show(this.i18n.t('auth.loggedOut'), 'info');
    void this.router.navigateByUrl('/');
  }
}

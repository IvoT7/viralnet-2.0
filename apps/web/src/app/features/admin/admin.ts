import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { API_URL } from '../../core/api/api-url';
import { Auth, type Role, type User } from '../../core/auth/auth';
import { I18n } from '../../core/i18n/i18n';
import { NumberPipe, TranslatePipe } from '../../core/i18n/pipes';
import { ToastService } from '../../shared/toast';
import { ActivityCharts, type ActivityDay } from './activity-charts';
import { AdminPathogens } from './admin-pathogens';
import { AdminRegions } from './admin-regions';

interface Count {
  total: number;
  lastWeek: number;
}

/** GET /api/admin/activity (see apps/server/src/admin/activity.service.ts). */
export interface Activity {
  users: Count & { admins: number };
  scenarios: Count;
  runs: Count;
  games: Count;
  multiplayer: Count;
  achievements: { total: number };
  /** Missing for a few minutes when the website is updated before the API. */
  days?: ActivityDay[];
}

/** /admin (adminGuard): M6 Administration. Activity (FR-18), accounts and roles (FR-17), diseases and regions (FR-16). */
@Component({
  selector: 'vn-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, DatePipe, NumberPipe, ActivityCharts, AdminPathogens, AdminRegions],
  templateUrl: './admin.html',
  styleUrl: './admin.css',
})
export class Admin {
  private readonly apiUrl = inject(API_URL);
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18n);
  protected readonly auth = inject(Auth);

  protected readonly users = httpResource<User[]>(() => `${this.apiUrl}/users`, { defaultValue: [] });
  protected readonly activity = httpResource<Activity>(() => `${this.apiUrl}/admin/activity`);

  /** The tiles, in order: dictionary key and the numbers. */
  protected tiles(a: Activity): { key: string; total: number; lastWeek: number | null }[] {
    return [
      { key: 'admin.kpiUsers', ...a.users },
      { key: 'admin.kpiScenarios', ...a.scenarios },
      { key: 'admin.kpiRuns', ...a.runs },
      { key: 'admin.kpiGames', ...a.games },
      { key: 'admin.kpiMultiplayer', ...a.multiplayer },
      { key: 'admin.kpiAchievements', total: a.achievements.total, lastWeek: null },
    ];
  }

  protected isMe(u: User): boolean {
    return u.id === this.auth.user()?.id;
  }

  /** The server checks the current role on every admin request, so the change counts at once. */
  protected setRole(u: User, role: Role): void {
    if (role === u.role) return;
    this.http.patch<User>(`${this.apiUrl}/users/${encodeURIComponent(u.id)}/role`, { role }).subscribe({
      next: () => {
        this.toast.show(this.i18n.t('admin.roleChanged', { name: u.displayName }), 'success');
        this.users.reload();
        this.activity.reload();
      },
      error: () => {
        this.toast.show(this.i18n.t('admin.failed'), 'danger');
        this.users.reload();
      },
    });
  }
}

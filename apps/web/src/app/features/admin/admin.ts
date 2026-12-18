import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { API_URL } from '../../core/api/api-url';
import type { User } from '../../core/auth/auth';
import { TranslatePipe } from '../../core/i18n/pipes';

/** /admin (adminGuard): the list of accounts. Start of M6 Admin (FR-17). */
@Component({
  selector: 'vn-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, DatePipe],
  template: `
    <div class="admin container">
      <p class="eyebrow">{{ 'admin.eyebrow' | t }}</p>
      <h1>{{ 'admin.title' | t }}</h1>
      <section class="panel panel-pad">
        <h2 class="panel-title">{{ 'admin.users' | t }} ({{ users.value().length }})</h2>
        @if (users.error()) {
          <p class="muted">{{ 'saved.offline' | t }}</p>
        } @else {
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">{{ 'auth.displayName' | t }}</th>
                  <th scope="col">{{ 'auth.email' | t }}</th>
                  <th scope="col">{{ 'admin.role' | t }}</th>
                  <th scope="col">{{ 'profile.since' | t }}</th>
                </tr>
              </thead>
              <tbody>
                @for (u of users.value(); track u.id) {
                  <tr>
                    <td>{{ u.displayName }}</td>
                    <td class="mono">{{ u.email }}</td>
                    <td>
                      <span class="badge" [class.badge-good]="u.role === 'admin'" [class.badge-muted]="u.role !== 'admin'">
                        {{ (u.role === 'admin' ? 'profile.admin' : 'profile.user') | t }}
                      </span>
                    </td>
                    <td class="mono">{{ u.createdAt | date: 'dd.MM.yyyy' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    </div>
  `,
  styles: `
    .admin { padding-top: 36px; padding-bottom: 64px; display: grid; gap: 14px; }
    h1 { margin: 0 0 6px; font-size: 28px; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th { text-align: left; font-weight: 600; color: var(--text-2); font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; }
    th, td { padding: 10px 12px; border-bottom: 1px solid var(--border); white-space: nowrap; }
  `,
})
export class Admin {
  private readonly apiUrl = inject(API_URL);
  protected readonly users = httpResource<User[]>(() => `${this.apiUrl}/users`, { defaultValue: [] });
}

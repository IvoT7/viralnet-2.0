import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { API_URL } from '../../core/api/api-url';
import { I18n } from '../../core/i18n/i18n';
import { NumberPipe, TranslatePipe } from '../../core/i18n/pipes';
import { ToastService } from '../../shared/toast';
import { minTrimmedLength } from '../../shared/validators';

/** A row of `regions` (see apps/server/src/admin/region.store.ts). */
export interface RegionRow {
  id: number;
  /** Engine city id; null for regions an admin added. */
  slug: string | null;
  name: string;
  population: number;
  hospitalBeds: number;
}

/**
 * Admin: the regions in the database (FR-16). The 20 cities from the engine are shown but can't
 * be changed; admins can add their own and edit or delete those.
 */
@Component({
  selector: 'vn-admin-regions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslatePipe, NumberPipe],
  templateUrl: './admin-regions.html',
  styleUrl: './admin-section.css',
})
export class AdminRegions {
  private readonly apiUrl = inject(API_URL);
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18n);

  protected readonly rows = httpResource<RegionRow[]>(() => `${this.apiUrl}/admin/regions`, { defaultValue: [] });
  protected readonly editing = signal<RegionRow | null>(null);
  protected readonly saving = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, minTrimmedLength(2), Validators.maxLength(60)]],
    population: [5000, [Validators.required, Validators.min(100), Validators.max(5_000_000), Validators.pattern(/^\d+$/)]],
    hospitalBeds: [6, [Validators.required, Validators.min(0), Validators.max(100_000), Validators.pattern(/^\d+$/)]],
  });

  protected invalid(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || control.dirty);
  }

  protected edit(row: RegionRow): void {
    this.editing.set(row);
    this.form.setValue({ name: row.name, population: row.population, hospitalBeds: row.hospitalBeds });
  }

  protected cancel(): void {
    this.editing.set(null);
    this.form.reset();
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const body = { name: value.name.trim(), population: Number(value.population), hospitalBeds: Number(value.hospitalBeds) };
    const editing = this.editing();
    const request = editing
      ? this.http.patch<RegionRow>(`${this.apiUrl}/admin/regions/${editing.id}`, body)
      : this.http.post<RegionRow>(`${this.apiUrl}/admin/regions`, body);
    this.saving.set(true);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.show(this.i18n.t('admin.saved', { name: body.name }), 'success');
        this.cancel();
        this.rows.reload();
      },
      error: (err: { status?: number }) => {
        this.saving.set(false);
        this.toast.show(this.i18n.t(err.status === 409 ? 'admin.nameTaken' : 'admin.failed'), 'danger');
      },
    });
  }

  protected remove(row: RegionRow): void {
    if (!confirm(this.i18n.t('admin.confirmDelete', { name: row.name }))) return;
    this.http.delete(`${this.apiUrl}/admin/regions/${row.id}`).subscribe({
      next: () => {
        this.toast.show(this.i18n.t('admin.deleted', { name: row.name }), 'success');
        if (this.editing()?.id === row.id) this.cancel();
        this.rows.reload();
      },
      error: () => this.toast.show(this.i18n.t('admin.failed'), 'danger'),
    });
  }
}

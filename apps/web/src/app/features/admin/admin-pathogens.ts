import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { API_URL } from '../../core/api/api-url';
import { I18n } from '../../core/i18n/i18n';
import { NumberPipe, TranslatePipe } from '../../core/i18n/pipes';
import { ToastService } from '../../shared/toast';
import { minTrimmedLength } from '../../shared/validators';

/** A row of `pathogens` (see apps/server/src/admin/pathogen.store.ts). */
export interface PathogenRow {
  id: number;
  slug: string;
  name: string;
  beta: number;
  incubationDays: number;
  infectiousDays: number;
  mortalityRate: number;
  preset: boolean;
}

/**
 * Admin: the diseases in the database (FR-16). Engine presets are shown but can't be changed;
 * admins can add their own and edit or delete those.
 */
@Component({
  selector: 'vn-admin-pathogens',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslatePipe, NumberPipe],
  templateUrl: './admin-pathogens.html',
  styleUrl: './admin-section.css',
})
export class AdminPathogens {
  private readonly apiUrl = inject(API_URL);
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18n);

  protected readonly rows = httpResource<PathogenRow[]>(() => `${this.apiUrl}/admin/pathogens`, { defaultValue: [] });
  /** The disease being edited, or null when the form adds a new one. */
  protected readonly editing = signal<PathogenRow | null>(null);
  protected readonly saving = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, minTrimmedLength(2), Validators.maxLength(60)]],
    beta: [0.4, [Validators.required, Validators.min(0.01), Validators.max(10)]],
    incubationDays: [5, [Validators.required, Validators.min(0.5), Validators.max(60)]],
    infectiousDays: [7, [Validators.required, Validators.min(1), Validators.max(60)]],
    /** Shown in percent; the API stores a share (0–1). */
    mortalityPercent: [1, [Validators.required, Validators.min(0), Validators.max(100)]],
  });

  private readonly values = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  /** Shown while typing, because players know R₀ and not β. */
  protected readonly r0 = computed(() => (this.values().beta ?? 0) * (this.values().infectiousDays ?? 0));

  protected invalid(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || control.dirty);
  }

  protected edit(row: PathogenRow): void {
    this.editing.set(row);
    this.form.setValue({
      name: row.name,
      beta: row.beta,
      incubationDays: row.incubationDays,
      infectiousDays: row.infectiousDays,
      mortalityPercent: Math.round(row.mortalityRate * 10000) / 100,
    });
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
    const { name, beta, incubationDays, infectiousDays, mortalityPercent } = this.form.getRawValue();
    const body = { name: name.trim(), beta, incubationDays, infectiousDays, mortalityRate: mortalityPercent / 100 };
    const editing = this.editing();
    const request = editing
      ? this.http.patch<PathogenRow>(`${this.apiUrl}/admin/pathogens/${editing.id}`, body)
      : this.http.post<PathogenRow>(`${this.apiUrl}/admin/pathogens`, body);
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

  protected remove(row: PathogenRow): void {
    if (!confirm(this.i18n.t('admin.confirmDelete', { name: row.name }))) return;
    this.http.delete(`${this.apiUrl}/admin/pathogens/${row.id}`).subscribe({
      next: () => {
        this.toast.show(this.i18n.t('admin.deleted', { name: row.name }), 'success');
        if (this.editing()?.id === row.id) this.cancel();
        this.rows.reload();
      },
      error: () => this.toast.show(this.i18n.t('admin.failed'), 'danger'),
    });
  }
}

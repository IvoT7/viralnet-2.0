import { ChangeDetectionStrategy, Component, computed, inject, input, type OnInit, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  type AbstractControl,
  type FormControl,
  type FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  type ValidationErrors,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  getPathogen,
  INTERVENTION_TYPES,
  type Intervention,
  type InterventionType,
  PATHOGENS,
  type ScenarioConfig,
  seriesToCsv,
} from '@viralnet/engine';
import { debounceTime, map, startWith } from 'rxjs';
import { I18n } from '../../core/i18n/i18n';
import { LocalizedPipe, NumberPipe, TranslatePipe } from '../../core/i18n/pipes';
import { COMPARE_COLORS, INTERVENTION_COLORS, STATE_COLORS } from '../../core/theme';
import { Chart } from '../../shared/chart';
import { CountUpDirective } from '../../shared/count-up.directive';
import { SliderField } from '../../shared/slider-field';
import { ToastService } from '../../shared/toast';
import { type LabView, mainChart, type PinnedScenario, rtChart } from './lab-charts';
import { SimulationService } from './simulation.service';

type InterventionForm = FormGroup<{
  id: FormControl<string>;
  type: FormControl<InterventionType>;
  startDay: FormControl<number>;
  endDay: FormControl<number>;
}>;

type QuickPreset = 'none' | 'early' | 'lockdown' | 'vaccine';

const QUICK_PRESETS: Record<QuickPreset, { type: InterventionType; startDay: number; endDay: number }[]> = {
  none: [],
  early: [
    { type: 'masks', startDay: 10, endDay: 220 },
    { type: 'distancing', startDay: 10, endDay: 90 },
  ],
  lockdown: [{ type: 'lockdown', startDay: 25, endDay: 85 }],
  vaccine: [
    { type: 'masks', startDay: 15, endDay: 300 },
    { type: 'vaccination', startDay: 60, endDay: 730 },
  ],
};

const POPULATION_PRESETS = [
  { key: 'lab.popCountry', value: 1_840_000 },
  { key: 'lab.popSkopje', value: 526_000 },
  { key: 'lab.popBitola', value: 85_000 },
  { key: 'lab.popTown', value: 20_000 },
];

/** Shareable state, kept short so it fits in a URL. */
interface SharedScenario {
  p: string;
  r0: number;
  inc: number;
  inf: number;
  ifr: number;
  pop: number;
  i0: number;
  d: number;
  n: number;
  seed: number;
  iv: [InterventionType, number, number][];
}

function endAfterStart(control: AbstractControl): ValidationErrors | null {
  const { startDay, endDay } = control.value as { startDay: number; endDay: number };
  return endDay < startDay ? { order: true } : null;
}

function infectedWithinPopulation(control: AbstractControl): ValidationErrors | null {
  const { population, initialInfected } = control.value as { population: number; initialInfected: number };
  return initialInfected > population ? { tooManyInfected: true } : null;
}

@Component({
  selector: 'vn-lab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, LocalizedPipe, NumberPipe, Chart, CountUpDirective, SliderField],
  providers: [SimulationService],
  templateUrl: './lab.html',
  styleUrl: './lab.css',
})
export class Lab implements OnInit {
  /** ?s=... query parameter with a shared scenario (bound by the router). */
  readonly s = input<string>();

  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly sim = inject(SimulationService);
  protected readonly i18n = inject(I18n);
  private readonly toast = inject(ToastService);

  protected readonly pathogens = PATHOGENS;
  protected readonly interventionTypes = INTERVENTION_TYPES;
  protected readonly interventionColors = INTERVENTION_COLORS;
  protected readonly stateColors = STATE_COLORS;
  protected readonly populationPresets = POPULATION_PRESETS;
  protected readonly quickPresets: QuickPreset[] = ['none', 'early', 'lockdown', 'vaccine'];

  protected readonly form = this.fb.group(
    {
      pathogenId: ['covid19'],
      r0: [2.8, [Validators.required, Validators.min(0.1), Validators.max(20)]],
      incubationDays: [5, [Validators.required, Validators.min(0.5), Validators.max(30)]],
      infectiousDays: [7, [Validators.required, Validators.min(0.5), Validators.max(30)]],
      ifrPct: [0.6, [Validators.required, Validators.min(0), Validators.max(80)]],
      population: [1_840_000, [Validators.required, Validators.min(1000), Validators.max(10_000_000)]],
      initialInfected: [20, [Validators.required, Validators.min(1), Validators.max(100_000)]],
      days: [365, [Validators.required, Validators.min(30), Validators.max(730)]],
      runs: [50, [Validators.required, Validators.min(5), Validators.max(200)]],
      seed: [42, [Validators.required]],
      interventions: this.fb.array<InterventionForm>([]),
    },
    { validators: [infectedWithinPopulation] },
  );

  protected readonly value = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );

  protected readonly view = signal<LabView>('all');
  protected readonly logScale = signal(false);
  protected readonly pinned = signal<PinnedScenario[]>([]);

  protected readonly result = this.sim.result;

  protected readonly isCustom = computed(() => {
    const v = this.value();
    const p = getPathogen(v.pathogenId);
    return (
      Math.abs(p.r0 - v.r0) > 1e-9 ||
      p.incubationDays !== v.incubationDays ||
      p.infectiousDays !== v.infectiousDays ||
      Math.abs(p.ifr * 100 - v.ifrPct) > 1e-9
    );
  });

  protected readonly herdImmunity = computed(() => Math.max(0, 1 - 1 / Math.max(0.01, this.value().r0)));

  protected readonly mainOptions = computed(() => {
    const r = this.result();
    if (!r) return null;
    return mainChart(r, this.view(), this.logScale(), this.currentInterventions(), this.pinned(), this.chartText());
  });

  protected readonly rtOptions = computed(() => {
    const r = this.result();
    return r ? rtChart(r, this.chartText()) : null;
  });

  private readonly currentInterventions = computed<Intervention[]>(() =>
    this.value().interventions.map((iv) => ({ ...iv })),
  );

  private readonly chartText = computed(() => {
    this.i18n.lang(); // rebuild chart labels when the language changes
    return {
      t: (key: string, params?: Record<string, string | number>) => this.i18n.t(key, params),
      fmt: (v: number, style: Parameters<I18n['format']>[1] = 'int') => this.i18n.format(v, style),
    };
  });

  constructor() {
    this.form.valueChanges.pipe(startWith(null), debounceTime(120), takeUntilDestroyed()).subscribe(() => {
      if (this.form.valid) this.sim.run(this.toConfig(), this.form.controls.runs.value);
    });
  }

  ngOnInit(): void {
    const shared = this.s();
    if (shared) this.loadShared(shared);
  }

  protected get interventions() {
    return this.form.controls.interventions;
  }

  protected choosePathogen(id: string): void {
    const p = getPathogen(id);
    this.form.patchValue({
      pathogenId: id,
      r0: p.r0,
      incubationDays: p.incubationDays,
      infectiousDays: p.infectiousDays,
      ifrPct: Math.round(p.ifr * 1000) / 10,
    });
  }

  protected setPopulation(value: number): void {
    this.form.controls.population.setValue(value);
  }

  protected addIntervention(type: InterventionType, startDay = 20, endDay = 120): void {
    const days = this.form.controls.days.value;
    this.interventions.push(this.interventionGroup(type, Math.min(startDay, days), Math.min(endDay, days)));
  }

  protected removeIntervention(index: number): void {
    this.interventions.removeAt(index);
  }

  protected applyQuick(preset: QuickPreset): void {
    this.interventions.clear({ emitEvent: false });
    for (const iv of QUICK_PRESETS[preset]) {
      this.interventions.push(this.interventionGroup(iv.type, iv.startDay, iv.endDay), { emitEvent: false });
    }
    this.form.updateValueAndValidity();
  }

  protected newSeed(): void {
    this.form.controls.seed.setValue(Math.floor(Math.random() * 100_000));
  }

  protected spanStyle(iv: { startDay: number; endDay: number }): { left: string; width: string } {
    const days = this.value().days || 1;
    const start = Math.max(0, Math.min(days, iv.startDay));
    const end = Math.max(start, Math.min(days, iv.endDay));
    return { left: `${(start / days) * 100}%`, width: `${Math.max(1, ((end - start) / days) * 100)}%` };
  }

  protected pin(): void {
    const r = this.result();
    const pins = this.pinned();
    if (!r) return;
    if (pins.length >= 3) {
      this.toast.show(this.i18n.t('lab.pinFull'), 'danger');
      return;
    }
    const used = new Set(pins.map((p) => p.label));
    const label = ['A', 'B', 'C'].find((l) => !used.has(l)) ?? 'A';
    const color = COMPARE_COLORS[['A', 'B', 'C'].indexOf(label)];
    this.pinned.set([
      ...pins,
      { label, color, I: [...r.median.I], peak: r.summary.peakInfected.median, deaths: r.summary.deaths.median },
    ]);
    this.view.set('compare');
    this.toast.show(this.i18n.t('lab.pinned', { name: label }), 'success');
  }

  protected unpin(label: string): void {
    this.pinned.update((list) => list.filter((p) => p.label !== label));
  }

  protected exportCsv(): void {
    const r = this.result();
    if (!r) return;
    const blob = new Blob([seriesToCsv(r.median)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `viralnet-${this.value().pathogenId}-${this.value().days}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
    this.toast.show(this.i18n.t('lab.exported'), 'success');
  }

  protected async share(): Promise<void> {
    const v = this.form.getRawValue();
    const data: SharedScenario = {
      p: v.pathogenId,
      r0: v.r0,
      inc: v.incubationDays,
      inf: v.infectiousDays,
      ifr: v.ifrPct,
      pop: v.population,
      i0: v.initialInfected,
      d: v.days,
      n: v.runs,
      seed: v.seed,
      iv: v.interventions.map((iv) => [iv.type, iv.startDay, iv.endDay]),
    };
    const encoded = btoa(JSON.stringify(data)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const url = new URL(window.location.href);
    url.searchParams.set('s', encoded);
    history.replaceState(history.state, '', url);
    try {
      await navigator.clipboard.writeText(url.toString());
      this.toast.show(this.i18n.t('lab.linkCopied'), 'success');
    } catch {
      this.toast.show(this.i18n.t('lab.linkReady'), 'info');
    }
  }

  private loadShared(encoded: string): void {
    try {
      const json = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
      const d = JSON.parse(json) as SharedScenario;
      this.interventions.clear({ emitEvent: false });
      for (const [type, start, end] of d.iv ?? []) {
        if (INTERVENTION_TYPES.includes(type)) {
          this.interventions.push(this.interventionGroup(type, Number(start), Number(end)), { emitEvent: false });
        }
      }
      this.form.patchValue({
        pathogenId: PATHOGENS.some((p) => p.id === d.p) ? d.p : 'covid19',
        r0: Number(d.r0),
        incubationDays: Number(d.inc),
        infectiousDays: Number(d.inf),
        ifrPct: Number(d.ifr),
        population: Number(d.pop),
        initialInfected: Number(d.i0),
        days: Number(d.d),
        runs: Number(d.n),
        seed: Number(d.seed),
      });
      this.toast.show(this.i18n.t('lab.loadedShared'), 'success');
    } catch {
      this.toast.show(this.i18n.t('lab.badLink'), 'danger');
    }
  }

  private interventionGroup(type: InterventionType, startDay: number, endDay: number): InterventionForm {
    return this.fb.group(
      {
        id: [`${type}-${Math.random().toString(36).slice(2, 8)}`],
        type: [type],
        startDay: [startDay, [Validators.required, Validators.min(0)]],
        endDay: [endDay, [Validators.required, Validators.min(0)]],
      },
      { validators: [endAfterStart] },
    ) as InterventionForm;
  }

  private toConfig(): ScenarioConfig {
    const v = this.form.getRawValue();
    return {
      population: v.population,
      initialInfected: v.initialInfected,
      days: v.days,
      seed: v.seed,
      disease: {
        r0: v.r0,
        incubationDays: v.incubationDays,
        infectiousDays: v.infectiousDays,
        ifr: v.ifrPct / 100,
      },
      interventions: v.interventions.map((iv) => ({ ...iv })),
    };
  }
}

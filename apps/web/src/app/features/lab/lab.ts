import { ChangeDetectionStrategy, Component, computed, inject, input, type OnInit, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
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
import { debounceTime, filter, finalize, forkJoin, map, startWith, type Subscription, take } from 'rxjs';
import { Auth } from '../../core/auth/auth';
import { ColorScheme } from '../../core/color-scheme';
import { I18n } from '../../core/i18n/i18n';
import { LocalizedPipe, NumberPipe, TranslatePipe } from '../../core/i18n/pipes';
import { COMPARE_COLORS, INTERVENTION_COLORS, STATE_COLORS } from '../../core/theme';
import { Chart } from '../../shared/chart';
import { CountUpDirective } from '../../shared/count-up.directive';
import { SliderField } from '../../shared/slider-field';
import { ToastService } from '../../shared/toast';
import { type LabView, mainChart, type PinnedScenario, rtChart } from './lab-charts';
import { MyScenarios, type SavedRef } from './my-scenarios';
import { downloadPdfReport } from './pdf-report';
import { SavedScenarios, type ServerCheck } from './saved-scenarios';
import { decodeShared, encodeShared, type SharedScenario } from './share-link';
import { sameSummary, ScenarioApi } from './scenario-api';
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

function endAfterStart(control: AbstractControl): ValidationErrors | null {
  const { startDay, endDay } = control.value as { startDay: number; endDay: number };
  return endDay < startDay ? { order: true } : null;
}

/** People already immune at the start (from the "Already immune" percentage). */
export function immuneCount(population: number, immunePct: number): number {
  return Math.round((population * immunePct) / 100);
}

function infectedWithinPopulation(control: AbstractControl): ValidationErrors | null {
  const { population, initialInfected, immunePct } = control.value as {
    population: number;
    initialInfected: number;
    immunePct: number;
  };
  return initialInfected + immuneCount(population, immunePct) > population ? { tooManyInfected: true } : null;
}

@Component({
  selector: 'vn-lab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    LocalizedPipe,
    NumberPipe,
    Chart,
    CountUpDirective,
    SliderField,
    SavedScenarios,
  ],
  providers: [SimulationService],
  templateUrl: './lab.html',
  styleUrl: './lab.css',
})
export class Lab implements OnInit {
  /** ?s=... query parameter with a shared scenario (bound by the router). */
  readonly s = input<string>();
  /** ?id=... query parameter: a scenario saved on the server (id or share code). */
  readonly id = input<string>();

  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly sim = inject(SimulationService);
  protected readonly i18n = inject(I18n);
  private readonly toast = inject(ToastService);
  protected readonly api = inject(ScenarioApi);
  protected readonly myScenarios = inject(MyScenarios);
  protected readonly auth = inject(Auth);
  private readonly scheme = inject(ColorScheme);

  private readonly mainChartRef = viewChild<Chart>('mainChart');
  private readonly rtChartRef = viewChild<Chart>('rtChart');

  protected readonly saving = signal(false);
  protected readonly exporting = signal(false);
  /** Name of the scenario loaded from or saved to the server (title of the PDF). */
  protected readonly scenarioName = signal<string | null>(null);
  /** Share code of the scenario loaded from or saved to the server. */
  private readonly shareCode = signal<string | null>(null);
  /** The server's run of the last saved scenario compared with the browser's. */
  protected readonly serverCheck = signal<ServerCheck | null>(null);
  private checkSub: Subscription | null = null;
  /** Emits when the Web Worker is not running a simulation. */
  private readonly simIdle$ = toObservable(this.sim.running).pipe(filter((running) => !running));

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
      /** % of people already immune on day 0 (an earlier wave or vaccination). */
      immunePct: [0, [Validators.required, Validators.min(0), Validators.max(95)]],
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

  /** "COVID-19, 1.840.000 people" — the name suggested when saving. */
  protected readonly defaultName = computed(() => {
    const v = this.value();
    const name = this.i18n.pick(getPathogen(v.pathogenId).name);
    return `${name}${this.isCustom() ? '*' : ''}, ${this.i18n.format(v.population, 'compact')}`;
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
      colors: this.scheme.chartColors(), // and when the theme changes
    };
  });

  constructor() {
    this.form.valueChanges.pipe(startWith(null), debounceTime(120), takeUntilDestroyed()).subscribe(() => {
      // The check was about the scenario as it was saved.
      this.checkSub?.unsubscribe();
      this.serverCheck.set(null);
      if (this.form.valid) this.sim.run(this.toConfig(), this.form.controls.runs.value);
    });
  }

  ngOnInit(): void {
    const id = this.id();
    const shared = this.s();
    if (id && this.api.enabled) this.loadFromServer(id);
    else if (shared) this.loadShared(shared);
  }

  protected get interventions() {
    return this.form.controls.interventions;
  }

  /** Arrow keys move through the diseases like a radio group (only the chosen one is in the Tab order). */
  protected pathogenKey(event: KeyboardEvent, index: number): void {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    const target = step
      ? (index + step + PATHOGENS.length) % PATHOGENS.length
      : event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? PATHOGENS.length - 1
          : null;
    if (target === null) return;
    event.preventDefault();
    this.choosePathogen(PATHOGENS[target].id);
    const group = (event.currentTarget as HTMLElement).parentElement;
    group?.querySelectorAll<HTMLElement>('[role="radio"]')[target]?.focus();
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
      ...(v.immunePct > 0 ? { im: v.immunePct } : {}),
      d: v.days,
      n: v.runs,
      seed: v.seed,
      iv: v.interventions.map((iv) => [iv.type, iv.startDay, iv.endDay]),
    };
    const encoded = encodeShared(data);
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

  /** Saves the current scenario to the server, remembers it in "My scenarios" and copies its short link. */
  protected saveToServer(name: string): void {
    const v = this.form.getRawValue();
    if (this.form.invalid) {
      this.toast.show(this.i18n.t('lab.fixErrors'), 'danger');
      return;
    }
    this.saving.set(true);
    this.api
      .save(name, v.pathogenId, this.toConfig())
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: async (saved) => {
          this.checkOnServer(saved.id, v.runs);
          this.myScenarios.add({ id: saved.id, name: saved.name, shareCode: saved.shareCode, createdAt: saved.createdAt });
          this.scenarioName.set(saved.name);
          this.shareCode.set(saved.shareCode);
          const url = this.serverLink(saved.shareCode);
          history.replaceState(history.state, '', url);
          try {
            await navigator.clipboard.writeText(url);
            this.toast.show(this.i18n.t('saved.savedCopied'), 'success');
          } catch {
            this.toast.show(this.i18n.t('saved.saved'), 'success');
          }
        },
        error: () => this.toast.show(this.i18n.t('saved.offline'), 'danger', 4500),
      });
  }

  /**
   * Asks the server to run the saved scenario with the same engine (the result is kept in
   * simulation_runs) and checks that it got the same numbers as this browser. Same seed,
   * same engine → same epidemic, which is what multiplayer will rely on.
   */
  private checkOnServer(id: string, runs: number): void {
    this.checkSub?.unsubscribe();
    this.serverCheck.set('running');
    // If the browser is still running the simulation (saved right after a change), wait for it.
    const local$ = this.simIdle$.pipe(
      take(1),
      map(() => this.result()),
    );
    this.checkSub = forkJoin({ server: this.api.run(id, runs), local: local$ }).subscribe({
      next: ({ server, local }) =>
        this.serverCheck.set(local ? (sameSummary(local.summary, server.summary) ? 'same' : 'different') : null),
      error: () => this.serverCheck.set(null),
    });
  }

  protected openSaved(ref: SavedRef): void {
    this.loadFromServer(ref.shareCode);
  }

  protected removeSaved(ref: SavedRef): void {
    this.api.remove(ref.id).subscribe({
      next: () => {
        this.myScenarios.remove(ref.id);
        this.toast.show(this.i18n.t('saved.deleted'), 'success');
      },
      error: (error: { status?: number }) => {
        // Already gone on the server: just forget it here too.
        if (error.status === 404) this.myScenarios.remove(ref.id);
        else if (error.status === 403) this.toast.show(this.i18n.t('saved.notOwner'), 'danger', 4500);
        else this.toast.show(this.i18n.t('saved.offline'), 'danger', 4500);
      },
    });
  }

  /** A4 report: parameters, measures, results and both charts (FR-07). */
  protected async exportPdf(): Promise<void> {
    const r = this.result();
    if (!r || this.exporting()) return;
    const v = this.form.getRawValue();
    const pathogen = getPathogen(v.pathogenId);
    this.exporting.set(true);
    try {
      await downloadPdfReport(
        {
          title: this.scenarioName() ?? this.defaultName(),
          diseaseName: this.i18n.pick(pathogen.name),
          custom: this.isCustom(),
          r0: v.r0,
          incubationDays: v.incubationDays,
          infectiousDays: v.infectiousDays,
          ifrPct: v.ifrPct,
          population: v.population,
          initialInfected: v.initialInfected,
          immunePct: v.immunePct,
          days: v.days,
          runs: r.runs,
          seed: v.seed,
          interventions: v.interventions,
          summary: r.summary,
          herdImmunity: this.herdImmunity(),
          mainChart: this.mainChartRef()?.toPng(this.scheme.chartColors().exportBg),
          rtChart: this.rtChartRef()?.toPng(this.scheme.chartColors().exportBg),
          link: this.shareCode() ? this.serverLink(this.shareCode()!) : undefined,
          date: new Date(),
        },
        (key, params) => this.i18n.t(key, params),
        (value, style) => this.i18n.format(value, style),
        `viralnet-${v.pathogenId}-${v.days}d.pdf`,
      );
      this.toast.show(this.i18n.t('pdf.done'), 'success');
    } catch {
      this.toast.show(this.i18n.t('pdf.failed'), 'danger');
    } finally {
      this.exporting.set(false);
    }
  }

  private loadFromServer(idOrCode: string): void {
    this.api.get(idOrCode).subscribe({
      next: (saved) => {
        const c = saved.config;
        this.applyScenario({
          pathogenId: saved.pathogen ?? 'covid19',
          r0: c.disease.r0,
          incubationDays: c.disease.incubationDays,
          infectiousDays: c.disease.infectiousDays,
          ifrPct: Math.round(c.disease.ifr * 100 * 1000) / 1000,
          population: c.population,
          initialInfected: c.initialInfected,
          immunePct: c.initialImmune ? Math.round((c.initialImmune / c.population) * 1000) / 10 : 0,
          days: c.days,
          seed: c.seed ?? 42,
          interventions: c.interventions.map((iv) => [iv.type, iv.startDay, iv.endDay]),
        });
        this.scenarioName.set(saved.name);
        this.shareCode.set(saved.shareCode);
        history.replaceState(history.state, '', this.serverLink(saved.shareCode));
        this.toast.show(this.i18n.t('saved.loaded', { name: saved.name }), 'success');
      },
      error: (error: { status?: number }) =>
        this.toast.show(this.i18n.t(error.status === 404 ? 'saved.notFound' : 'saved.offline'), 'danger', 4500),
    });
  }

  private serverLink(shareCode: string): string {
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('id', shareCode);
    return url.toString();
  }

  private applyScenario(d: {
    pathogenId: string;
    r0: number;
    incubationDays: number;
    infectiousDays: number;
    ifrPct: number;
    population: number;
    initialInfected: number;
    immunePct?: number;
    days: number;
    seed: number;
    runs?: number;
    interventions: [InterventionType, number, number][];
  }): void {
    this.interventions.clear({ emitEvent: false });
    for (const [type, start, end] of d.interventions) {
      if (INTERVENTION_TYPES.includes(type)) {
        this.interventions.push(this.interventionGroup(type, Number(start), Number(end)), { emitEvent: false });
      }
    }
    this.form.patchValue({
      pathogenId: PATHOGENS.some((p) => p.id === d.pathogenId) ? d.pathogenId : 'covid19',
      r0: Number(d.r0),
      incubationDays: Number(d.incubationDays),
      infectiousDays: Number(d.infectiousDays),
      ifrPct: Number(d.ifrPct),
      population: Number(d.population),
      initialInfected: Number(d.initialInfected),
      immunePct: Number(d.immunePct ?? 0),
      days: Number(d.days),
      seed: Number(d.seed),
      ...(d.runs ? { runs: Number(d.runs) } : {}),
    });
  }

  private loadShared(encoded: string): void {
    try {
      const d = decodeShared(encoded);
      this.applyScenario({
        pathogenId: d.p,
        r0: d.r0,
        incubationDays: d.inc,
        infectiousDays: d.inf,
        ifrPct: d.ifr,
        population: d.pop,
        initialInfected: d.i0,
        immunePct: d.im ?? 0,
        days: d.d,
        runs: d.n,
        seed: d.seed,
        interventions: d.iv ?? [],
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
      // Left out when 0, so older saved scenarios and links stay exactly the same.
      ...(v.immunePct > 0 ? { initialImmune: immuneCount(v.population, v.immunePct) } : {}),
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

import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { debounceTime } from 'rxjs';
import { API_URL } from '../../core/api/api-url';
import { ColorScheme } from '../../core/color-scheme';
import { I18n } from '../../core/i18n/i18n';
import { LocalizedPipe, NumberPipe, TranslatePipe } from '../../core/i18n/pipes';
import { Chart } from '../../shared/chart';
import { SliderField } from '../../shared/slider-field';
import { encodeShared } from '../lab/share-link';
import { SimulationService } from '../lab/simulation.service';
import {
  comparisonScenario,
  COVID,
  type CovidEstimate,
  type CovidSeries,
  reportedPerWeek,
  toShared,
  WEEKS_AFTER,
} from './covid-model';
import { compareChart, type DataChartText, timelineChart } from './data-charts';
import { addDays, DEFAULT_WAVE, WAVES } from './waves';

const COUNTRY = 'MKD';
const RUNS = 40;

/**
 * /data — module M5 (FR-14, FR-15): COVID-19 in North Macedonia from Our World in Data,
 * a β estimate from a growing wave (done by the API with the shared engine), and the
 * engine's simulation of that wave next to what really happened.
 */
@Component({
  selector: 'vn-data',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, LocalizedPipe, NumberPipe, Chart, SliderField],
  providers: [SimulationService],
  templateUrl: './data.html',
  styleUrl: './data.css',
})
export class RealData {
  private readonly apiUrl = inject(API_URL);
  protected readonly i18n = inject(I18n);
  protected readonly sim = inject(SimulationService);
  private readonly scheme = inject(ColorScheme);

  /** False when the app runs without the API (apiUrl ''): the page explains instead. */
  protected readonly enabled = this.apiUrl !== '';
  protected readonly waves = WAVES;
  protected readonly covid = COVID;
  protected readonly weeksAfter = WEEKS_AFTER;

  /** The wave picked with the buttons, or 'custom' after the dates were changed by hand. */
  protected readonly wave = signal(DEFAULT_WAVE);
  protected readonly from = signal(WAVES.find((w) => w.id === DEFAULT_WAVE)!.from);
  protected readonly to = signal(WAVES.find((w) => w.id === DEFAULT_WAVE)!.to);
  protected readonly validRange = computed(() => this.from() < this.to());

  /** Weekly numbers for the whole pandemic (signal-based HTTP; idle when there is no API). */
  protected readonly series = httpResource<CovidSeries>(() =>
    this.enabled ? `${this.apiUrl}/covid/${COUNTRY}` : undefined,
  );

  /** β and R0 for the chosen weeks; asks the API again whenever the dates change. */
  protected readonly estimate = httpResource<CovidEstimate>(() =>
    this.enabled && this.validRange()
      ? { url: `${this.apiUrl}/covid/${COUNTRY}/estimate`, params: { from: this.from(), to: this.to() } }
      : undefined,
  );

  /** The loaded values, or undefined while loading or after an error (reading value() then would throw). */
  private readonly seriesData = computed(() => (this.series.hasValue() ? this.series.value() : undefined));
  private readonly estimateData = computed(() => (this.estimate.hasValue() ? this.estimate.value() : undefined));

  /** "What if" controls for the comparison. R0 jumps to every new estimate; you can move it after. */
  protected readonly r0Control = new FormControl(COVID.r0, { nonNullable: true });
  protected readonly shareControl = new FormControl(25, { nonNullable: true });
  private readonly r0 = toSignal(this.r0Control.valueChanges.pipe(debounceTime(150)), { initialValue: COVID.r0 });
  private readonly sharePct = toSignal(this.shareControl.valueChanges.pipe(debounceTime(150)), { initialValue: 25 });

  protected readonly totals = computed(() => {
    const s = this.seriesData();
    if (!s) return null;
    const peak = s.weeks.reduce((best, w) => (w.cases > best.cases ? w : best), s.weeks[0]);
    return { cases: s.totalCases, deaths: s.totalDeaths, cfr: s.totalDeaths / Math.max(1, s.totalCases), peak };
  });

  /** The weeks shown in the comparison: the growing part plus WEEKS_AFTER weeks. */
  protected readonly compareWeeks = computed(() => {
    const s = this.seriesData();
    if (!s || !this.validRange()) return [];
    const last = addDays(this.to(), WEEKS_AFTER * 7);
    return s.weeks.filter((w) => w.week >= this.from() && w.week <= last);
  });

  protected readonly scenario = computed(() => {
    const s = this.seriesData();
    const weeks = this.compareWeeks();
    // Wait for the estimate, so the first run already uses the estimated R0.
    if (!s || weeks.length < 2 || !this.estimateData()) return null;
    return comparisonScenario(weeks[0].cases, this.r0(), this.sharePct() / 100, s.population, weeks.length);
  });

  protected readonly model = computed(() => {
    const result = this.sim.result();
    return result ? reportedPerWeek(result, this.sharePct() / 100) : null;
  });

  protected readonly compareStats = computed(() => {
    const weeks = this.compareWeeks();
    const model = this.model();
    const result = this.sim.result();
    const s = this.seriesData();
    if (!model || !result || !s || weeks.length === 0) return null;
    const realPeak = Math.max(...weeks.map((w) => w.cases));
    const shown = model.median.slice(0, weeks.length);
    const modelPeak = Math.max(...shown);
    return {
      realPeak,
      modelPeak,
      times: modelPeak / Math.max(1, realPeak),
      lastWeek: weeks[weeks.length - 1].week,
      attackRate: result.summary.totalInfected.median / s.population,
    };
  });

  protected readonly labLink = computed(() => {
    const config = this.scenario();
    return config ? encodeShared(toShared(config)) : null;
  });

  private readonly chartText = computed<DataChartText>(() => {
    const lang = this.i18n.lang(); // rebuild chart labels when the language changes
    const months = lang === 'mk' ? null : new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    const days = lang === 'mk' ? null : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    return {
      t: (key, params) => this.i18n.t(key, params),
      fmt: (value, style) => this.i18n.format(value, style),
      date: (iso) => (days ? days.format(new Date(`${iso}T00:00:00Z`)) : iso.split('-').reverse().join('.')),
      month: (iso) => (months ? months.format(new Date(`${iso}T00:00:00Z`)) : `${iso.slice(5, 7)}.${iso.slice(0, 4)}`),
      colors: this.scheme.chartColors(), // rebuild when the theme changes
    };
  });

  protected readonly timelineOptions = computed(() => {
    const s = this.seriesData();
    if (!s) return null;
    const window = this.validRange() ? { from: this.from(), to: this.to() } : null;
    return timelineChart(s.weeks, window, this.chartText());
  });

  protected readonly compareOptions = computed(() => {
    const weeks = this.compareWeeks();
    if (weeks.length === 0) return null;
    return compareChart(weeks, this.model(), this.to(), this.chartText());
  });

  protected readonly date = (iso: string) => this.chartText().date(iso);

  constructor() {
    // A new estimate moves the R0 slider to it.
    effect(() => {
      const estimate = this.estimateData();
      if (estimate) this.r0Control.setValue(Math.round(Math.min(20, Math.max(0.5, estimate.r0)) * 100) / 100);
    });
    // Re-run the simulation (in the Web Worker) whenever the comparison changes.
    effect(() => {
      const config = this.scenario();
      if (config) this.sim.run(config, RUNS);
    });
  }

  protected pickWave(id: string): void {
    const wave = WAVES.find((w) => w.id === id);
    if (!wave) return;
    this.wave.set(id);
    this.from.set(wave.from);
    this.to.set(wave.to);
  }

  protected setDate(which: 'from' | 'to', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    (which === 'from' ? this.from : this.to).set(value);
    this.wave.set('custom');
  }

  /** 400 from the API means the window has too few weeks with cases. */
  protected readonly estimateError = computed(() => {
    if (!this.validRange()) return 'data.errOrder';
    const error = this.estimate.error() as { status?: number } | undefined;
    if (!error) return null;
    return error.status === 400 ? 'data.errWindow' : 'data.errOffline';
  });
}

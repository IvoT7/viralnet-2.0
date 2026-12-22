import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { debounceTime, filter } from 'rxjs';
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
  deathsPerWeek,
  r0FromRt,
  reportedPerWeek,
  suggestedImmuneShare,
  toShared,
  WEEKS_AFTER,
} from './covid-model';
import { compareChart, type DataChartText, deathsChart, timelineChart } from './data-charts';
import { addDays, DEFAULT_WAVE, WAVES } from './waves';

const COUNTRY = 'MKD';
const RUNS = 40;
/** The R0 slider's top: Delta with many people immune reaches about 9. */
export const MAX_R0 = 12;

/**
 * /data — module M5 (FR-14, FR-15): COVID-19 in Macedonia from Our World in Data,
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
  protected readonly maxR0 = MAX_R0;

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

  /**
   * "What if" controls for the comparison. "Already immune" jumps to the suggestion for the wave,
   * and R0 to every new estimate; you can move both after.
   */
  protected readonly r0Control = new FormControl(COVID.r0, { nonNullable: true });
  protected readonly shareControl = new FormControl(25, { nonNullable: true });
  protected readonly immuneControl = new FormControl(0, { nonNullable: true });
  protected readonly ifrControl = new FormControl(Math.round(COVID.ifr * 1000) / 10, { nonNullable: true });
  // Not debounced one by one: they depend on each other, so they must change together. The run waits instead (constructor).
  private readonly r0 = toSignal(this.r0Control.valueChanges, { initialValue: this.r0Control.value });
  private readonly sharePct = toSignal(this.shareControl.valueChanges, { initialValue: this.shareControl.value });
  protected readonly immunePct = toSignal(this.immuneControl.valueChanges, { initialValue: this.immuneControl.value });
  private readonly ifrPct = toSignal(this.ifrControl.valueChanges, { initialValue: this.ifrControl.value });
  protected readonly covidIfrPct = Math.round(COVID.ifr * 1000) / 10;

  protected readonly totals = computed(() => {
    const s = this.seriesData();
    if (!s) return null;
    const peak = s.weeks.reduce((best, w) => (w.cases > best.cases ? w : best), s.weeks[0]);
    return { cases: s.totalCases, deaths: s.totalDeaths, cfr: s.totalDeaths / Math.max(1, s.totalCases), peak };
  });

  /** Cases reported before the wave, and the share of people that makes if only `share` were reported. */
  protected readonly suggestion = computed(() => {
    const s = this.seriesData();
    if (!s || !this.validRange()) return null;
    return suggestedImmuneShare(s.weeks, this.from(), this.sharePct() / 100, s.population);
  });

  /**
   * The estimate with "already immune" taken into account: the growth shows Rt, and
   * R0 = Rt / (1 − immune share). The API's own numbers assume nobody was immune.
   */
  protected readonly adjusted = computed(() => {
    const e = this.estimateData();
    if (!e) return null;
    const immune = this.immunePct() / 100;
    return { rt: e.r0, r0: r0FromRt(e.r0, immune), beta: e.beta / (1 - immune), immune };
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
    // Wait for the estimate: before it there is no R0 to simulate.
    if (!s || weeks.length < 2 || !this.estimateData()) return null;
    return comparisonScenario({
      firstWeekCases: weeks[0].cases,
      r0: this.r0(),
      reportedShare: this.sharePct() / 100,
      immuneShare: this.immunePct() / 100,
      ifr: this.ifrPct() / 100,
      population: s.population,
      weeks: weeks.length,
    });
  });

  protected readonly model = computed(() => {
    const result = this.sim.result();
    return result ? reportedPerWeek(result, this.sharePct() / 100) : null;
  });

  protected readonly deathsModel = computed(() => {
    const result = this.sim.result();
    return result ? deathsPerWeek(result) : null;
  });

  /** Deaths in the shown weeks: reported, and the model's median with its 90% range. */
  protected readonly deathStats = computed(() => {
    const weeks = this.compareWeeks();
    const model = this.deathsModel();
    if (!model || weeks.length === 0) return null;
    const total = (values: readonly number[]) => values.slice(0, weeks.length).reduce((a, b) => a + b, 0);
    return {
      weeks: weeks.length,
      real: weeks.reduce((sum, w) => sum + w.deaths, 0),
      model: total(model.median),
      low: total(model.low),
      high: total(model.high),
    };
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
    const short = lang === 'mk' ? null : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    return {
      t: (key, params) => this.i18n.t(key, params),
      fmt: (value, style) => this.i18n.format(value, style),
      date: (iso) => (days ? days.format(new Date(`${iso}T00:00:00Z`)) : iso.split('-').reverse().join('.')),
      month: (iso) => (months ? months.format(new Date(`${iso}T00:00:00Z`)) : `${iso.slice(5, 7)}.${iso.slice(0, 4)}`),
      day: (iso) => (short ? short.format(new Date(`${iso}T00:00:00Z`)) : `${iso.slice(8, 10)}.${iso.slice(5, 7)}`),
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

  protected readonly deathsOptions = computed(() => {
    const weeks = this.compareWeeks();
    if (weeks.length === 0) return null;
    return deathsChart(weeks, this.deathsModel(), this.to(), this.chartText());
  });

  protected readonly date = (iso: string) => this.chartText().date(iso);

  constructor() {
    // A new wave (or reported share) moves "already immune" to its suggestion.
    effect(() => {
      const suggestion = this.suggestion();
      if (suggestion) this.immuneControl.setValue(Math.round(suggestion.share * 100));
    });
    // A new estimate, or a new immune share, moves the R0 slider to the matching R0.
    effect(() => {
      const adjusted = this.adjusted();
      if (adjusted) this.r0Control.setValue(Math.round(Math.min(MAX_R0, Math.max(0.5, adjusted.r0)) * 100) / 100);
    });
    // Re-run the simulation (in the Web Worker) once the comparison stops changing. A new estimate moves
    // "already immune" and then R0; without the wait the page would first show a run with the old R0.
    toObservable(this.scenario)
      .pipe(
        debounceTime(150),
        filter((config) => config !== null),
        takeUntilDestroyed(),
      )
      .subscribe((config) => this.sim.run(config, RUNS));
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

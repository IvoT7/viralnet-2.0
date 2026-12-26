import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  CITIES,
  createWorld,
  DIFFICULTIES,
  type Difficulty,
  getPathogen,
  type GameEvent,
  type MutationKind,
  PATHOGENS,
  POLICIES,
  type PolicyDef,
  type PolicyId,
} from '@viralnet/engine';
import { Auth } from '../../core/auth/auth';
import { I18n } from '../../core/i18n/i18n';
import { LocalizedPipe, NumberPipe, TranslatePipe } from '../../core/i18n/pipes';
import { ColorScheme } from '../../core/color-scheme';
import { STATE_COLORS, withAlpha } from '../../core/theme';
import { Chart, type ChartOptions } from '../../shared/chart';
import { CountUpDirective } from '../../shared/count-up.directive';
import { ToastService } from '../../shared/toast';
import { GameService, type Speed } from './game.service';
import { AchievementsApi } from '../profile/achievements-api';
import { LeaderboardApi, type SubmitResult } from './leaderboard-api';
import { MapView3d } from './map-view';

const POLICY_ICONS: Record<PolicyId, string> = {
  masks: '😷',
  testing: '🧪',
  distancing: '🚫',
  schools: '🏫',
  travel: '🚌',
  lockdown: '🔒',
  hospitals: '🏥',
  vaccination: '💉',
  campaign: '📣',
};

const BAD_NEWS = new Set(['hospitals_full', 'deaths_milestone', 'trust_low', 'bankrupt', 'infected_milestone', 'mutation']);

const VARIANT_ICONS: Record<MutationKind, string> = { contagious: '⚡', deadly: '☠', escape: '🛡' };
const GOOD_NEWS = new Set(['vaccine_ready', 'peak_passed', 'hospitals_recovered', 'game_over']);

@Component({
  selector: 'vn-command',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe, LocalizedPipe, NumberPipe, MapView3d, Chart, CountUpDirective],
  providers: [GameService],
  templateUrl: './command.html',
  styleUrl: './command.css',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class Command {
  protected readonly game = inject(GameService);
  protected readonly i18n = inject(I18n);
  private readonly scheme = inject(ColorScheme);
  private readonly toast = inject(ToastService);
  protected readonly auth = inject(Auth);
  protected readonly leaderboard = inject(LeaderboardApi);
  private readonly achievements = inject(AchievementsApi);

  /** Leaderboard on the end screen: idle → sending → done, or error (can try again). */
  protected readonly submitState = signal<'idle' | 'sending' | 'done' | 'error'>('idle');
  protected readonly submitResult = signal<SubmitResult | null>(null);
  protected readonly submitError = signal('lead.errFailed');

  protected readonly pathogens = PATHOGENS;
  protected readonly cities = [...CITIES].sort((a, b) => b.population - a.population);
  protected readonly policies = POLICIES;
  protected readonly icons = POLICY_ICONS;
  protected readonly variantIcons = VARIANT_ICONS;
  protected readonly colors = STATE_COLORS;
  protected readonly difficulties: Difficulty[] = ['easy', 'normal', 'hard'];
  protected readonly difficultySettings = DIFFICULTIES;
  protected readonly speeds: Exclude<Speed, 0>[] = [1, 2, 4];

  // Setup choices
  protected readonly pathogenId = signal('covid19');
  protected readonly originId = signal('skopje');
  protected readonly difficulty = signal<Difficulty>('normal');

  protected readonly snapshot = this.game.snapshot;

  /** Before the game starts, the map shows the country at rest. */
  private readonly previewCities = computed(
    () => createWorld({ disease: getPathogen('covid19'), originCityId: this.originId(), initialInfected: 0 }).cities,
  );

  protected readonly mapCities = computed(() => this.snapshot()?.cities ?? this.previewCities());
  protected readonly mapSelection = computed(() =>
    this.game.phase() === 'setup' ? this.originId() : this.game.selectedCityId(),
  );

  protected readonly travelFactor = computed(() => {
    const active = this.snapshot()?.active;
    if (!active) return 1;
    return (active.travel ? 0.2 : 1) * (active.lockdown ? 0.3 : 1);
  });

  protected readonly trustTone = computed(() => {
    const trust = this.snapshot()?.trust ?? 70;
    return trust >= 55 ? 'good' : trust >= 30 ? 'warn' : 'bad';
  });

  protected readonly budgetPct = computed(() => {
    const s = this.snapshot();
    return s ? (s.budget / s.startBudget) * 100 : 100;
  });

  protected readonly selectedCityInfo = computed(() => {
    const state = this.game.selectedCity();
    if (!state) return null;
    const city = CITIES.find((c) => c.id === state.id)!;
    return { city, state, load: state.capacity > 0 ? state.hospitalized / state.capacity : 0 };
  });

  /** The five cities with the most active infections right now. */
  protected readonly topCities = computed(() => {
    const s = this.snapshot();
    if (!s) return [];
    const ranked = [...s.cities].sort((a, b) => b.I - a.I).slice(0, 5);
    const max = Math.max(1, ranked[0]?.I ?? 1);
    return ranked
      .filter((c) => c.I > 0)
      .map((c) => ({ id: c.id, name: CITIES.find((x) => x.id === c.id)!.name, infected: c.I, share: c.I / max }));
  });

  protected readonly detailChart = computed<ChartOptions | null>(() => {
    const s = this.snapshot();
    if (!s) return null;
    this.i18n.lang();
    const info = this.selectedCityInfo();
    const infected = info ? info.state.history : s.history.I;
    const deaths = info ? null : s.history.D;
    return this.smallChart(infected, deaths, s.maxDays);
  });

  protected readonly endChart = computed<ChartOptions | null>(() => {
    const s = this.snapshot();
    if (!s || this.game.phase() !== 'over') return null;
    return this.smallChart(s.history.I, s.history.D, s.day);
  });

  protected start(): void {
    this.submitState.set('idle');
    this.submitResult.set(null);
    this.game.start({ pathogenId: this.pathogenId(), originCityId: this.originId(), difficulty: this.difficulty() });
  }

  /** Sends the setup and moves; the server replays the game and ranks its own score. */
  protected submitScore(): void {
    const game = this.game.submission();
    if (!game || this.submitState() === 'sending') return;
    this.submitState.set('sending');
    this.leaderboard.submit(game).subscribe({
      next: (result) => {
        this.submitResult.set(result);
        this.submitState.set('done');
        this.announceAchievements();
      },
      error: (err: unknown) => {
        const status = err instanceof HttpErrorResponse ? err.status : -1;
        this.submitError.set(status === 429 ? 'auth.errTooMany' : status === 0 ? 'auth.errServer' : 'lead.errFailed');
        this.submitState.set('error');
      },
    });
  }

  /** Asking for the achievements also saves the new ones; each new one gets a toast. */
  private announceAchievements(): void {
    this.achievements.mine().subscribe({
      next: (list) => {
        for (const a of list.filter((x) => x.isNew)) {
          this.toast.show(this.i18n.t('ach.new', { title: this.i18n.t(`ach.${a.id}.title`) }), 'success', 4500);
        }
      },
      // The score is saved either way; the profile shows the achievements later.
      error: () => undefined,
    });
  }

  protected rankText(result: SubmitResult): string {
    return this.i18n.t('lead.rank', { rank: result.rank, level: this.i18n.t(`diff.${result.entry.difficulty}`) });
  }

  protected togglePolicy(policy: PolicyDef): void {
    const result = this.game.toggle(policy.id);
    if (result && !result.ok) {
      const key = result.reason === 'locked' ? 'cmd.err.locked' : result.reason === 'budget' ? 'cmd.err.budget' : 'cmd.err.over';
      this.toast.show(this.i18n.t(key, { day: policy.unlockDay ?? 0 }), 'danger');
    }
  }

  protected onKey(event: KeyboardEvent): void {
    if (this.game.phase() !== 'playing') return;
    const target = event.target as HTMLElement | null;
    if (target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) return;
    if (event.code === 'Space') {
      event.preventDefault();
      this.game.togglePause();
    } else if (event.key === '1') this.game.setSpeed(1);
    else if (event.key === '2') this.game.setSpeed(2);
    else if (event.key === '3') this.game.setSpeed(4);
    else if (event.key === 'Escape') this.game.select(null);
  }

  protected newsText(e: GameEvent): string {
    const city = e.cityId ? CITIES.find((c) => c.id === e.cityId) : undefined;
    // An escape variant that found vaccinated people says how many lost their protection.
    const lost = e.type === 'mutation' && e.variant === 'escape' && (e.count ?? 0) > 0;
    const key = e.type !== 'mutation' ? `news.${e.type}` : lost ? 'news.mutation.escapeLost' : `news.mutation.${e.variant}`;
    return this.i18n.t(key, {
      city: city ? this.i18n.pick(city.name) : '',
      name: e.value !== undefined ? this.variantName(e.value) : '',
      policy: e.policyId ? this.i18n.t(`policy.${e.policyId}`) : '',
      value: e.value !== undefined ? this.i18n.format(e.value) : '',
      count: e.count !== undefined ? this.i18n.format(e.count) : '',
    });
  }

  protected newsTone(e: GameEvent): 'bad' | 'good' | 'info' {
    return BAD_NEWS.has(e.type) ? 'bad' : GOOD_NEWS.has(e.type) ? 'good' : 'info';
  }

  /** Variants are named with Greek letters in the order they appear: Alpha, Beta, Gamma. */
  protected variantName(index: number): string {
    return this.i18n.t(`variant.name.${index}`);
  }

  protected policyEffect(p: PolicyDef): string {
    return this.i18n.t(`policy.${p.id}.desc`);
  }

  /** Theme tokens: the same colours as before in dark, darker ones with enough contrast in light. */
  protected gradeColor(grade: string): string {
    return grade === 'S' || grade === 'A' ? 'var(--good)' : grade === 'B' ? 'var(--accent)' : grade === 'C' ? 'var(--warn)' : 'var(--bad)';
  }

  private smallChart(infected: readonly number[], deaths: readonly number[] | null, maxDays: number): ChartOptions {
    const fmt = (v: number) => this.i18n.format(v, 'compact');
    // Read inside the computed charts, so they are rebuilt when the theme changes.
    const c = this.scheme.chartColors();
    return {
      backgroundColor: 'transparent',
      animation: false,
      grid: { left: 4, right: 8, top: 10, bottom: 4, containLabel: true },
      tooltip: {
        trigger: 'axis',
        backgroundColor: c.tooltipBg,
        borderColor: c.tooltipBorder,
        textStyle: { color: c.text, fontSize: 12 },
        valueFormatter: (v: unknown) => this.i18n.format(Number(v)),
      },
      xAxis: {
        type: 'value',
        min: 0,
        max: Math.max(maxDays, 10),
        axisLabel: { color: c.text3, fontSize: 10 },
        axisLine: { lineStyle: { color: c.grid } },
        splitLine: { show: false },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: c.grid } },
        axisLabel: { color: c.text3, fontSize: 10, formatter: fmt },
      },
      series: [
        {
          id: 'i',
          name: this.i18n.t('state.I'),
          type: 'line',
          showSymbol: false,
          data: infected.map((v, d) => [d, v]),
          lineStyle: { color: STATE_COLORS.I, width: 2 },
          itemStyle: { color: STATE_COLORS.I },
          areaStyle: { color: withAlpha(STATE_COLORS.I, 0.15) },
        },
        ...(deaths
          ? [
              {
                id: 'd',
                name: this.i18n.t('state.D'),
                type: 'line',
                showSymbol: false,
                data: deaths.map((v, d) => [d, v]),
                lineStyle: { color: STATE_COLORS.D, width: 1.5 },
                itemStyle: { color: STATE_COLORS.D },
              },
            ]
          : []),
      ],
    };
  }
}

import { HttpErrorResponse, httpResource } from '@angular/common/http';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  CITIES,
  createWorld,
  dailyChallenge,
  dailyDate,
  DIFFICULTIES,
  type Difficulty,
  getPathogen,
  type GameEvent,
  POLICIES,
  type PolicyDef,
} from '@viralnet/engine';
import { Diseases, isBuiltIn } from '../../core/api/diseases';
import { Auth } from '../../core/auth/auth';
import { I18n } from '../../core/i18n/i18n';
import { LocalizedPipe, NumberPipe, TranslatePipe } from '../../core/i18n/pipes';
import { ColorScheme } from '../../core/color-scheme';
import { prefersReducedMotion, STATE_COLORS, withAlpha } from '../../core/theme';
import { Chart, type ChartOptions } from '../../shared/chart';
import { CountUpDirective } from '../../shared/count-up.directive';
import { ToastService } from '../../shared/toast';
import { GameService, type Speed } from './game.service';
import { AchievementsApi } from '../profile/achievements-api';
import { Guide, guideSeen, type GuideTarget, rememberGuide } from './guide';
import { type GameReplay, LeaderboardApi, type SubmitResult } from './leaderboard-api';
import { MapView3d } from './map-view';
import { newsText } from './news-text';
import { POLICY_ICONS, VARIANT_ICONS } from './policy-icons';


const BAD_NEWS = new Set(['hospitals_full', 'deaths_milestone', 'trust_low', 'bankrupt', 'infected_milestone', 'mutation']);

const GOOD_NEWS = new Set(['vaccine_ready', 'peak_passed', 'hospitals_recovered', 'game_over']);

@Component({
  selector: 'vn-command',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe, LocalizedPipe, NumberPipe, MapView3d, Chart, CountUpDirective, Guide],
  providers: [GameService, Diseases],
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

  /** ?replay=ID from the address: the leaderboard game to watch (component input binding). */
  readonly replay = input<string>();
  protected readonly replayGame = httpResource<GameReplay>(() => {
    const id = this.replay();
    return id && this.leaderboard.enabled ? this.leaderboard.replayUrl(id) : undefined;
  });
  protected readonly replayError = computed(() => {
    if (!this.leaderboard.enabled) return 'lead.noServer';
    const error = this.replayGame.error();
    if (!error) return null;
    const status = error instanceof HttpErrorResponse ? error.status : 0;
    return { 403: 'replay.errToday', 404: 'replay.errMissing', 410: 'replay.errOld' }[status] ?? 'auth.errServer';
  });

  /** Leaderboard on the end screen: idle → sending → done, or error (can try again). */
  protected readonly submitState = signal<'idle' | 'sending' | 'done' | 'error'>('idle');
  protected readonly submitResult = signal<SubmitResult | null>(null);
  protected readonly submitError = signal('lead.errFailed');

  protected readonly diseases = inject(Diseases);
  protected readonly isBuiltIn = isBuiltIn;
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

  /** Today's game, the same for everybody. */
  protected readonly daily = dailyChallenge(dailyDate(new Date()));
  protected readonly dailyPathogen = getPathogen(this.daily.pathogenId);
  protected readonly dailyCity = CITIES.find((c) => c.id === this.daily.originCityId)!;

  protected readonly snapshot = this.game.snapshot;

  /** The part of the screen the guide is explaining; null when the guide is closed. */
  protected readonly guide = signal<GuideTarget | null>(null);
  private speedBeforeGuide: Speed = 1;

  protected readonly savedCity = computed(() => CITIES.find((c) => c.id === this.game.saved()?.setup.originCityId)?.name);

  constructor() {
    // On a phone the panels are below each other, so the guide scrolls to the one it explains.
    const page = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterRenderEffect(() => {
      if (!this.guide() || !matchMedia('(max-width: 900px)').matches) return;
      page.querySelector('.guided')?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    });

    // Follows the address: a game to watch starts when it has loaded, and without ?replay= it ends.
    effect(() => {
      const wanted = this.replay();
      const loaded = this.replayGame.hasValue() ? this.replayGame.value() : null;
      untracked(() => {
        if (wanted && loaded) this.game.watch(loaded);
        else if (this.game.watching()) this.game.backToSetup();
      });
    });
  }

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
    this.resetSubmit();
    const pathogenId = this.pathogenId();
    const setup = { pathogenId, originCityId: this.originId(), difficulty: this.difficulty() };
    this.game.start(setup, undefined, this.diseases.find(pathogenId));
    this.guideFirstGame();
  }

  protected continueSaved(): void {
    this.resetSubmit();
    if (this.game.continueSaved()) this.guideFirstGame();
    else this.toast.show(this.i18n.t('cmd.savedTooOld'), 'danger');
  }

  protected watchAgain(): void {
    this.game.setSpeed(1);
    this.game.seek(0);
  }

  protected seek(event: Event): void {
    this.game.seek(Number((event.target as HTMLInputElement).value));
  }

  protected startDaily(): void {
    this.resetSubmit();
    const { pathogenId, originCityId, difficulty, seed } = this.daily;
    this.game.start({ pathogenId, originCityId, difficulty }, seed);
    this.guideFirstGame();
  }

  private guideFirstGame(): void {
    this.guide.set(null);
    if (!guideSeen()) this.openGuide();
  }

  /** The clock stands still while you read. */
  protected openGuide(): void {
    this.speedBeforeGuide = this.game.speed();
    this.game.setSpeed(0);
    this.guide.set('goal');
  }

  protected closeGuide(): void {
    rememberGuide();
    this.guide.set(null);
    // Unless the player already started the clock during the guide.
    if (this.game.speed() === 0) this.game.setSpeed(this.speedBeforeGuide);
  }

  private resetSubmit(): void {
    this.submitState.set('idle');
    this.submitResult.set(null);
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
        this.game.forgetSaved();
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
    // The guide has its own keys: Space presses its buttons and Escape closes it.
    if (this.game.phase() !== 'playing' || this.guide()) return;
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
    return newsText(this.i18n, e);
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

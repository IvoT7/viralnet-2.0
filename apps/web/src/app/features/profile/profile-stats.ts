import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Grade, gradeOf, PATHOGENS } from '@viralnet/engine';
import { ColorScheme } from '../../core/color-scheme';
import { I18n } from '../../core/i18n/i18n';
import { LocalizedPipe, NumberPipe, TranslatePipe } from '../../core/i18n/pipes';
import { withAlpha } from '../../core/theme';
import { Chart, type ChartOptions } from '../../shared/chart';
import type { LeaderboardEntry } from '../command/leaderboard-api';

type Game = Pick<LeaderboardEntry, 'score' | 'grade' | 'pathogen' | 'livesSaved' | 'createdAt'>;

export interface GameStats {
  count: number;
  averageScore: number;
  /** The grade a game with the average score would get. */
  averageGrade: Grade;
  livesSaved: number;
  best: Game;
  /** The best game with each disease, best first. */
  perDisease: Game[];
  /** Every score, oldest game first. */
  scores: number[];
}

/** Statistics of your submitted Command Center games, or null when there are none. */
export function gameStats(games: readonly Game[]): GameStats | null {
  if (games.length === 0) return null;
  const averageScore = Math.round(games.reduce((sum, g) => sum + g.score, 0) / games.length);
  const byScore = [...games].sort((a, b) => b.score - a.score);
  return {
    count: games.length,
    averageScore,
    averageGrade: gradeOf(averageScore),
    livesSaved: games.reduce((sum, g) => sum + g.livesSaved, 0),
    best: byScore[0],
    perDisease: byScore.filter((g, i) => byScore.findIndex((x) => x.pathogen === g.pathogen) === i),
    scores: [...games].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((g) => g.score),
  };
}

/** Your progress on the profile (FR-02): averages, the score of each game and the best one per disease. */
@Component({
  selector: 'vn-profile-stats',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Chart, TranslatePipe, NumberPipe, LocalizedPipe],
  template: `
    @if (stats(); as s) {
      <div class="tiles">
        <div class="kpi">
          <span class="kpi-label">{{ 'stats.count' | t }}</span>
          <span class="kpi-value">{{ s.count | num }}</span>
        </div>
        <div class="kpi">
          <span class="kpi-label">{{ 'stats.average' | t }}</span>
          <span class="kpi-value">{{ s.averageScore | num }}</span>
          <span class="kpi-sub">{{ 'stats.averageGrade' | t: { grade: s.averageGrade } }}</span>
        </div>
        <div class="kpi">
          <span class="kpi-label">{{ 'stats.best' | t }}</span>
          <span class="kpi-value">{{ s.best.score | num }}</span>
          <span class="kpi-sub">{{ diseaseName(s.best.pathogen) | loc }}</span>
        </div>
        <div class="kpi">
          <span class="kpi-label">{{ 'stats.livesSaved' | t }}</span>
          <span class="kpi-value">{{ s.livesSaved | num: 'compact' }}</span>
        </div>
      </div>
      <div class="details">
        @if (progressChart(); as options) {
          <div>
            <h3>{{ 'stats.progress' | t }}</h3>
            <vn-chart [options]="options" [label]="chartLabel()" />
          </div>
        }
        <div>
          <h3>{{ 'stats.perDisease' | t }}</h3>
          <ul>
            @for (g of s.perDisease; track g.pathogen) {
              <li>
                <span>{{ diseaseName(g.pathogen) | loc }}</span>
                <b class="mono">{{ g.score | num }} · {{ g.grade }}</b>
                <span class="bar"><span [style.width.%]="g.score / 10"></span></span>
              </li>
            }
          </ul>
        </div>
      </div>
    }
  `,
  styles: `
    /* A chart keeps its old width until it is drawn again; the page must not get wider meanwhile. */
    :host { display: block; margin-bottom: 16px; overflow-x: clip; }
    .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; }
    .kpi-label, .kpi-sub { white-space: normal; }
    .kpi-sub { color: var(--text-2); }
    .details { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 18px; margin-top: 16px; }
    .details > div { min-width: 0; }
    h3 { margin: 0 0 8px; font-size: 13px; }
    vn-chart { height: 170px; }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
    li { display: grid; grid-template-columns: 1fr auto; gap: 4px 10px; font-size: 13px; }
    .bar { grid-column: span 2; height: 5px; border-radius: 5px; background: var(--track); overflow: hidden; }
    .bar span { display: block; height: 100%; border-radius: 5px; background: var(--accent); }
  `,
})
export class ProfileStats {
  private readonly i18n = inject(I18n);
  private readonly scheme = inject(ColorScheme);

  readonly games = input.required<readonly Game[]>();

  protected readonly stats = computed(() => gameStats(this.games()));

  protected readonly chartLabel = computed(() => {
    const s = this.stats();
    if (!s) return '';
    const [first, last, best] = [s.scores[0], s.scores.at(-1)!, s.best.score];
    return this.i18n.t('stats.progressLabel', { first, last, best });
  });

  /** One game is a point, not progress, so the chart starts with the second one. */
  protected readonly progressChart = computed<ChartOptions | null>(() => {
    const scores = this.stats()?.scores ?? [];
    if (scores.length < 2) return null;
    const c = this.scheme.chartColors();
    return {
      backgroundColor: 'transparent',
      grid: { left: 4, right: 12, top: 10, bottom: 4, containLabel: true },
      tooltip: {
        trigger: 'axis',
        backgroundColor: c.tooltipBg,
        borderColor: c.tooltipBorder,
        textStyle: { color: c.text, fontSize: 12 },
      },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: scores.map((_, i) => String(i + 1)),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: c.grid } },
        axisLabel: { color: c.text2, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 1000,
        interval: 250,
        splitLine: { lineStyle: { color: c.grid } },
        axisLabel: { color: c.text2, fontSize: 11, formatter: (v: number) => this.i18n.format(v) },
      },
      series: [
        {
          id: 'score',
          name: this.i18n.t('end.score'),
          type: 'line',
          data: scores,
          symbol: 'circle',
          symbolSize: 8,
          showSymbol: scores.length <= 30,
          lineStyle: { color: c.accent, width: 2 },
          itemStyle: { color: c.accent },
          areaStyle: { color: withAlpha(c.accent, 0.1) },
        },
      ],
    };
  });

  protected diseaseName(id: string) {
    return PATHOGENS.find((p) => p.id === id)?.name ?? { mk: id, en: id };
  }
}

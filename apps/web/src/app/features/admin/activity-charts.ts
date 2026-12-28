import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ColorScheme } from '../../core/color-scheme';
import { I18n } from '../../core/i18n/i18n';
import { NumberPipe, TranslatePipe } from '../../core/i18n/pipes';
import { type ChartColors, PAIR_COLORS } from '../../core/theme';
import { Chart, type ChartOptions } from '../../shared/chart';

/** One day in GET /api/admin/activity. */
export interface ActivityDay {
  /** "2026-12-28" */
  date: string;
  users: number;
  games: number;
  multiplayer: number;
}

export interface DaySeries {
  name: string;
  color: string;
  values: number[];
}

/** "2026-12-28" → "28.12." */
export const shortDate = (iso: string): string => `${iso.slice(8)}.${iso.slice(5, 7)}.`;

/** Bars per day; more than one series is stacked, because together they are the day's total. */
export function dayBars(dates: readonly string[], series: readonly DaySeries[], c: ChartColors): ChartOptions {
  return {
    backgroundColor: 'transparent',
    animationDuration: 400,
    grid: { left: 4, right: 8, top: series.length > 1 ? 30 : 10, bottom: 4, containLabel: true },
    legend: {
      show: series.length > 1,
      top: 0,
      left: 0,
      icon: 'roundRect',
      itemWidth: 10,
      itemHeight: 10,
      textStyle: { color: c.text2, fontSize: 12 },
    },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: c.tooltipBg,
      borderColor: c.tooltipBorder,
      textStyle: { color: c.text, fontSize: 12 },
    },
    xAxis: {
      type: 'category',
      data: dates.map(shortDate),
      axisTick: { show: false },
      axisLine: { lineStyle: { color: c.grid } },
      axisLabel: { color: c.text2, fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      // People and games are whole numbers.
      minInterval: 1,
      splitLine: { lineStyle: { color: c.grid } },
      axisLabel: { color: c.text2, fontSize: 11 },
    },
    series: series.map((s, i) => ({
      id: `s${i}`,
      name: s.name,
      type: 'bar',
      stack: 'day',
      barMaxWidth: 18,
      data: s.values,
      itemStyle: { color: s.color, borderRadius: i === series.length - 1 ? [3, 3, 0, 0] : 0 },
    })),
  };
}

/** The last 30 days on the admin page (FR-18): new users and games per day, also as a table. */
@Component({
  selector: 'vn-activity-charts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Chart, TranslatePipe, NumberPipe],
  template: `
    @if (busyDays().length) {
      <div class="charts">
        <figure>
          <figcaption>{{ 'admin.newUsers' | t }} <span class="muted">· {{ 'admin.last30' | t }}</span></figcaption>
          <vn-chart [options]="usersChart()" [label]="('admin.newUsers' | t) + ', ' + ('admin.last30' | t)" />
        </figure>
        <figure>
          <figcaption>{{ 'admin.gamesPerDay' | t }} <span class="muted">· {{ 'admin.last30' | t }}</span></figcaption>
          <vn-chart [options]="gamesChart()" [label]="('admin.gamesPerDay' | t) + ', ' + ('admin.last30' | t)" />
        </figure>
      </div>
      <details>
        <summary>{{ 'admin.asTable' | t }}</summary>
        <div class="table-wrap" tabindex="0" role="region" [attr.aria-label]="'admin.asTable' | t">
          <table>
            <thead>
              <tr>
                <th scope="col">{{ 'admin.date' | t }}</th>
                <th scope="col">{{ 'admin.newUsers' | t }}</th>
                <th scope="col">{{ 'admin.kpiGames' | t }}</th>
                <th scope="col">{{ 'admin.kpiMultiplayer' | t }}</th>
              </tr>
            </thead>
            <tbody>
              @for (d of busyDays(); track d.date) {
                <tr>
                  <th scope="row">{{ shortDate(d.date) }}</th>
                  <td>{{ d.users | num }}</td>
                  <td>{{ d.games | num }}</td>
                  <td>{{ d.multiplayer | num }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </details>
    } @else {
      <p class="muted">{{ 'admin.noDays' | t }}</p>
    }
  `,
  styles: `
    /* A chart keeps its old width until it is drawn again; the page must not get wider meanwhile. */
    :host { display: block; margin-top: 18px; overflow-x: clip; }
    .charts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); gap: 18px; }
    figure { margin: 0; min-width: 0; }
    figcaption { font-size: 13px; font-weight: 600; margin-bottom: 6px; }
    figcaption .muted { font-weight: 400; }
    vn-chart { height: 200px; }
    details { margin-top: 12px; font-size: 13px; }
    summary { cursor: pointer; color: var(--text-2); }
    .table-wrap { overflow-x: auto; margin-top: 8px; }
    table { border-collapse: collapse; }
    th, td { padding: 6px 12px; border-bottom: 1px solid var(--border); text-align: right; white-space: nowrap; }
    th { color: var(--text-2); font-weight: 600; }
    th:first-child { text-align: left; }
    td { font-variant-numeric: tabular-nums; }
  `,
})
export class ActivityCharts {
  private readonly i18n = inject(I18n);
  private readonly scheme = inject(ColorScheme);

  readonly days = input.required<readonly ActivityDay[]>();

  protected readonly shortDate = shortDate;
  /** For the table, newest first; days without anything are left out. */
  protected readonly busyDays = computed(() =>
    this.days()
      .filter((d) => d.users + d.games + d.multiplayer > 0)
      .reverse(),
  );

  protected readonly usersChart = computed(() =>
    this.bars([{ key: 'admin.newUsers', color: 0, value: (d) => d.users }]),
  );
  protected readonly gamesChart = computed(() =>
    this.bars([
      { key: 'admin.kpiGames', color: 0, value: (d) => d.games },
      { key: 'admin.kpiMultiplayer', color: 1, value: (d) => d.multiplayer },
    ]),
  );

  private bars(series: { key: string; color: 0 | 1; value: (d: ActivityDay) => number }[]): ChartOptions {
    const colors = PAIR_COLORS[this.scheme.scheme()];
    return dayBars(
      this.days().map((d) => d.date),
      series.map((s) => ({ name: this.i18n.t(s.key), color: colors[s.color], values: this.days().map(s.value) })),
      this.scheme.chartColors(),
    );
  }
}

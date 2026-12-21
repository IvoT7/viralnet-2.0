import type { EnsembleResult, Intervention } from '@viralnet/engine';
import type { NumberStyle } from '../../core/i18n/i18n';
import { type ChartColors, INTERVENTION_COLORS, STATE_COLORS, withAlpha } from '../../core/theme';
import type { ChartOptions } from '../../shared/chart';

export type LabView = 'all' | 'active' | 'compare';

export interface PinnedScenario {
  label: string;
  color: string;
  I: number[];
  peak: number;
  deaths: number;
}

export interface ChartText {
  t: (key: string, params?: Record<string, string | number>) => string;
  fmt: (value: number, style?: NumberStyle) => string;
  /** Axis, grid and tooltip colours of the current theme. */
  colors: ChartColors;
}

const FONT = 'Inter Variable, Segoe UI, sans-serif';
const MONO = 'JetBrains Mono Variable, Consolas, monospace';

interface TooltipParam {
  axisValue: number | string;
  seriesName: string;
  marker: string;
  value: [number, number | null] | number;
}

function points(values: readonly number[], log = false): [number, number | null][] {
  return values.map((v, day) => [day, log && v < 1 ? null : v]);
}

function baseChart(text: ChartText, days: number, log: boolean): ChartOptions {
  return {
    backgroundColor: 'transparent',
    animationDuration: 600,
    animationDurationUpdate: 350,
    textStyle: { fontFamily: FONT, color: text.colors.text2 },
    grid: { left: 8, right: 18, top: 44, bottom: 28, containLabel: true },
    legend: {
      top: 0,
      left: 0,
      icon: 'roundRect',
      itemWidth: 12,
      itemHeight: 4,
      textStyle: { color: text.colors.text2, fontSize: 12 },
      inactiveColor: text.colors.text3,
    },
    tooltip: {
      trigger: 'axis',
      backgroundColor: text.colors.tooltipBg,
      borderColor: text.colors.tooltipBorder,
      textStyle: { color: text.colors.text, fontSize: 12, fontFamily: FONT },
      axisPointer: { type: 'line', lineStyle: { color: text.colors.pointer, type: 'dashed' } },
      formatter: (raw: unknown) => {
        const params = (Array.isArray(raw) ? raw : [raw]) as TooltipParam[];
        if (params.length === 0) return '';
        const day = params[0].axisValue;
        const rows = params
          .filter((p) => !p.seriesName.startsWith('_'))
          .map((p) => {
            const v = Array.isArray(p.value) ? p.value[1] : p.value;
            const shown = v === null || v === undefined ? '–' : text.fmt(Number(v), Math.abs(Number(v)) < 10 ? 'dec2' : 'int');
            return `<div style="display:flex;justify-content:space-between;gap:18px">${p.marker}<span style="flex:1">${p.seriesName}</span><b style="font-family:${MONO}">${shown}</b></div>`;
          })
          .join('');
        return `<div style="font-family:${MONO};color:${text.colors.text2};margin-bottom:4px">${text.t('chart.day', { day })}</div>${rows}`;
      },
    },
    xAxis: {
      type: 'value',
      min: 0,
      max: days,
      axisLine: { lineStyle: { color: text.colors.grid } },
      axisTick: { show: false },
      splitLine: { show: false },
      axisLabel: { color: text.colors.text3, fontFamily: MONO, fontSize: 11 },
    },
    yAxis: {
      type: log ? 'log' : 'value',
      min: log ? 1 : 0,
      splitLine: { lineStyle: { color: text.colors.grid } },
      axisLabel: {
        color: text.colors.text3,
        fontFamily: MONO,
        fontSize: 11,
        formatter: (v: number) => text.fmt(v, 'compact'),
      },
    },
  };
}

function line(id: string, name: string, color: string, data: [number, number | null][], extra: object = {}) {
  return {
    id,
    name,
    type: 'line',
    data,
    showSymbol: false,
    smooth: 0.2,
    color,
    lineStyle: { width: 2, color },
    emphasis: { focus: 'series' },
    ...extra,
  };
}

function band(prefix: string, low: readonly number[], high: readonly number[], color: string, log: boolean) {
  return [
    {
      id: `${prefix}_lo`,
      name: '_lo',
      type: 'line',
      data: points(low, log),
      stack: prefix,
      showSymbol: false,
      smooth: 0.2,
      lineStyle: { opacity: 0 },
      silent: true,
    },
    {
      id: `${prefix}_hi`,
      name: '_hi',
      type: 'line',
      data: high.map((h, day) => [day, log ? Math.max(0, h - Math.max(1, low[day])) : h - low[day]]),
      stack: prefix,
      showSymbol: false,
      smooth: 0.2,
      lineStyle: { opacity: 0 },
      areaStyle: { color: withAlpha(color, 0.16) },
      silent: true,
    },
  ];
}

function measuresArea(interventions: readonly Intervention[], days: number, text: ChartText) {
  return {
    silent: true,
    label: { position: 'insideTop', fontSize: 11, fontFamily: FONT, distance: 6 },
    data: interventions.map((iv) => [
      {
        xAxis: Math.max(0, iv.startDay),
        name: text.t(`iv.${iv.type}`),
        itemStyle: { color: withAlpha(INTERVENTION_COLORS[iv.type], 0.07) },
        label: { color: INTERVENTION_COLORS[iv.type] },
      },
      { xAxis: Math.min(days, iv.endDay) },
    ]),
  };
}

export function mainChart(
  result: EnsembleResult,
  view: LabView,
  log: boolean,
  interventions: readonly Intervention[],
  pinned: readonly PinnedScenario[],
  text: ChartText,
): ChartOptions {
  const { median, low, high, days } = result;
  const options = baseChart(text, days, log) as Record<string, unknown>;
  const name = (k: string) => text.t(`state.${k}`);
  const area = measuresArea(interventions, days, text);

  if (view === 'all') {
    options['series'] = [
      ...band('bandI', low.I, high.I, STATE_COLORS.I, log),
      line('S', name('S'), STATE_COLORS.S, points(median.S, log)),
      line('E', name('E'), STATE_COLORS.E, points(median.E, log)),
      line('I', name('I'), STATE_COLORS.I, points(median.I, log), { lineStyle: { width: 3, color: STATE_COLORS.I }, markArea: area }),
      line('R', name('R'), STATE_COLORS.R, points(median.R, log)),
      line('D', name('D'), STATE_COLORS.D, points(median.D, log)),
    ];
    (options['legend'] as Record<string, unknown>)['data'] = ['S', 'E', 'I', 'R', 'D'].map(name);
  } else if (view === 'active') {
    options['series'] = [
      ...band('bandI', low.I, high.I, STATE_COLORS.I, log),
      {
        id: 'new',
        name: text.t('chart.newInfections'),
        type: 'bar',
        data: points(median.newInfections, log),
        barWidth: '70%',
        itemStyle: { color: withAlpha(text.colors.accent, 0.45), borderRadius: [2, 2, 0, 0] },
      },
      line('E', name('E'), STATE_COLORS.E, points(median.E, log)),
      line('I', name('I'), STATE_COLORS.I, points(median.I, log), {
        lineStyle: { width: 3, color: STATE_COLORS.I },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: withAlpha(STATE_COLORS.I, 0.28) },
              { offset: 1, color: withAlpha(STATE_COLORS.I, 0) },
            ],
          },
        },
        markArea: area,
      }),
    ];
    (options['legend'] as Record<string, unknown>)['data'] = [name('I'), name('E'), text.t('chart.newInfections')];
  } else {
    options['series'] = [
      line('I', text.t('chart.current'), STATE_COLORS.I, points(median.I, log), {
        lineStyle: { width: 3, color: STATE_COLORS.I },
        markArea: area,
      }),
      ...pinned.map((p) =>
        line(`pin-${p.label}`, text.t('chart.scenario', { name: p.label }), p.color, points(p.I, log), {
          lineStyle: { width: 2, type: 'dashed', color: p.color },
        }),
      ),
    ];
    (options['legend'] as Record<string, unknown>)['data'] = [
      text.t('chart.current'),
      ...pinned.map((p) => text.t('chart.scenario', { name: p.label })),
    ];
  }
  return options;
}

export function rtChart(result: EnsembleResult, text: ChartText): ChartOptions {
  const options = baseChart(text, result.days, false) as Record<string, unknown>;
  options['grid'] = { left: 8, right: 18, top: 16, bottom: 24, containLabel: true };
  options['legend'] = { show: false };
  options['yAxis'] = {
    type: 'value',
    min: 0,
    splitLine: { lineStyle: { color: text.colors.grid } },
    axisLabel: {
      color: text.colors.text3,
      fontFamily: MONO,
      fontSize: 11,
      formatter: (v: number) => (Number.isInteger(v) ? text.fmt(v) : text.fmt(v, 'dec1')),
    },
  };
  options['series'] = [
    {
      id: 'rt',
      name: 'Rt',
      type: 'line',
      data: points(result.median.rt),
      showSymbol: false,
      smooth: 0.2,
      lineStyle: { width: 2.5, color: '#e8eef6' },
      itemStyle: { color: '#e8eef6' },
      markArea: {
        silent: true,
        data: [
          [{ yAxis: 1, itemStyle: { color: withAlpha(STATE_COLORS.I, 0.08) } }, { yAxis: 'max' }],
          [{ yAxis: 0, itemStyle: { color: withAlpha(STATE_COLORS.R, 0.08) } }, { yAxis: 1 }],
        ],
      },
      markLine: {
        silent: true,
        symbol: 'none',
        lineStyle: { color: text.colors.text3, type: 'dashed' },
        label: { formatter: 'R = 1', position: 'insideEndTop', color: text.colors.text2, fontFamily: MONO, fontSize: 11 },
        data: [{ yAxis: 1 }],
      },
    },
  ];
  return options;
}

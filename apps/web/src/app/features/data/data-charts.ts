import { STATE_COLORS, withAlpha } from '../../core/theme';
import type { ChartOptions } from '../../shared/chart';
import type { ChartText } from '../lab/lab-charts';
import type { CovidWeek } from './covid-model';

export interface DataChartText extends ChartText {
  /** Full date, for tooltips. */
  date: (iso: string) => string;
  /** Month and year, for axis labels over years. */
  month: (iso: string) => string;
  /** Day and month, for axis labels over a few weeks. */
  day: (iso: string) => string;
}

const FONT = 'Inter Variable, Segoe UI, sans-serif';
const MONO = 'JetBrains Mono Variable, Consolas, monospace';
const REAL = STATE_COLORS.I;

interface TooltipParam {
  axisValue: string;
  seriesName: string;
  marker: string;
  value: number | null;
}

function tooltip(text: DataChartText) {
  return {
    trigger: 'axis',
    backgroundColor: text.colors.tooltipBg,
    borderColor: text.colors.tooltipBorder,
    textStyle: { color: text.colors.text, fontSize: 12, fontFamily: FONT },
    axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(56, 225, 255, 0.06)' } },
    formatter: (raw: unknown) => {
      const params = (Array.isArray(raw) ? raw : [raw]) as TooltipParam[];
      if (params.length === 0) return '';
      const rows = params
        .filter((p) => !p.seriesName.startsWith('_') && p.value !== null && p.value !== undefined)
        .map(
          (p) =>
            `<div style="display:flex;justify-content:space-between;gap:18px">${p.marker}<span style="flex:1">${p.seriesName}</span><b style="font-family:${MONO}">${text.fmt(Number(p.value))}</b></div>`,
        )
        .join('');
      return `<div style="font-family:${MONO};color:${text.colors.text2};margin-bottom:4px">${text.t('data.weekEnding', { date: text.date(params[0].axisValue) })}</div>${rows}`;
    },
  };
}

function base(text: DataChartText, weeks: readonly string[], axisLabel: 'month' | 'day' = 'month'): Record<string, unknown> {
  return {
    backgroundColor: 'transparent',
    animationDuration: 600,
    animationDurationUpdate: 350,
    textStyle: { fontFamily: FONT, color: text.colors.text2 },
    grid: { left: 8, right: 12, top: 44, bottom: 28, containLabel: true },
    legend: {
      top: 0,
      left: 0,
      icon: 'roundRect',
      itemWidth: 12,
      itemHeight: 4,
      textStyle: { color: text.colors.text2, fontSize: 12 },
      inactiveColor: text.colors.text3,
    },
    tooltip: tooltip(text),
    xAxis: {
      type: 'category',
      data: weeks,
      axisLine: { lineStyle: { color: text.colors.grid } },
      axisTick: { show: false },
      axisLabel: { color: text.colors.text3, fontFamily: MONO, fontSize: 11, formatter: (v: string) => text[axisLabel](v) },
    },
  };
}

function valueAxis(text: DataChartText, extra: object = {}) {
  return {
    type: 'value',
    min: 0,
    splitLine: { lineStyle: { color: text.colors.grid } },
    axisLabel: { color: text.colors.text3, fontFamily: MONO, fontSize: 11, formatter: (v: number) => text.fmt(v, 'compact') },
    ...extra,
  };
}

/** The whole pandemic: weekly cases (bars) and deaths (line, right axis), with the chosen window shaded. */
export function timelineChart(
  weeks: readonly CovidWeek[],
  window: { from: string; to: string } | null,
  text: DataChartText,
): ChartOptions {
  const options = base(
    text,
    weeks.map((w) => w.week),
  );
  options['yAxis'] = [valueAxis(text), valueAxis(text, { splitLine: { show: false } })];
  options['series'] = [
    {
      id: 'cases',
      name: text.t('data.casesWeek'),
      type: 'bar',
      data: weeks.map((w) => w.cases),
      barWidth: '80%',
      itemStyle: { color: withAlpha(REAL, 0.75), borderRadius: [2, 2, 0, 0] },
      markArea: window
        ? {
            silent: true,
            itemStyle: { color: withAlpha(text.colors.accent, 0.1) },
            data: [[{ xAxis: window.from }, { xAxis: window.to }]],
          }
        : undefined,
    },
    {
      id: 'deaths',
      name: text.t('data.deathsWeek'),
      type: 'line',
      yAxisIndex: 1,
      data: weeks.map((w) => w.deaths),
      showSymbol: false,
      smooth: 0.2,
      color: STATE_COLORS.D,
      lineStyle: { width: 2, color: STATE_COLORS.D },
    },
  ];
  return options;
}

/**
 * Reality against the model for one wave: reported cases (bars) and what the model says
 * would have been reported (line + 10–90% band). The growing part used for the fit is shaded.
 */
/** Real weekly numbers (bars) against the model's median (line) and its 90% band. */
interface RealVsModel {
  weeks: readonly CovidWeek[];
  real: readonly number[];
  model: { median: readonly number[]; low: readonly number[]; high: readonly number[] } | null;
  fitTo: string;
  realName: string;
  modelName: string;
  realColor: string;
  modelColor: string;
}

function realVsModelChart(input: RealVsModel, text: DataChartText): ChartOptions {
  const { model } = input;
  const labels = input.weeks.map((w) => w.week);
  const options = base(text, labels, 'day');
  options['yAxis'] = valueAxis(text);
  const at = (values: readonly number[] | undefined) => labels.map((_, i) => (values && i < values.length ? Math.round(values[i]) : null));
  const series: object[] = [
    {
      id: 'real',
      name: input.realName,
      type: 'bar',
      data: [...input.real],
      barWidth: '70%',
      itemStyle: { color: withAlpha(input.realColor, 0.75), borderRadius: [2, 2, 0, 0] },
      markArea: {
        silent: true,
        itemStyle: { color: withAlpha(text.colors.accent, 0.07) },
        label: { show: true, position: 'insideTop', color: text.colors.text3, fontSize: 11, formatter: text.t('data.fitWindow') },
        data: [[{ xAxis: labels[0] }, { xAxis: input.fitTo }]],
      },
    },
  ];
  if (model) {
    const low = at(model.low);
    const high = at(model.high);
    series.push(
      { id: 'lo', name: '_lo', type: 'line', data: low, stack: 'band', showSymbol: false, lineStyle: { opacity: 0 }, silent: true },
      {
        id: 'hi',
        name: '_hi',
        type: 'line',
        data: high.map((h, i) => (h === null || low[i] === null ? null : h - (low[i] ?? 0))),
        stack: 'band',
        showSymbol: false,
        lineStyle: { opacity: 0 },
        areaStyle: { color: withAlpha(input.modelColor, 0.16) },
        silent: true,
      },
      {
        id: 'model',
        name: input.modelName,
        type: 'line',
        data: at(model.median),
        showSymbol: false,
        smooth: 0.2,
        color: input.modelColor,
        lineStyle: { width: 3, color: input.modelColor },
      },
    );
  }
  options['series'] = series;
  // Only name series that exist (ECharts warns about legend entries without a series).
  (options['legend'] as Record<string, unknown>)['data'] = model ? [input.realName, input.modelName] : [input.realName];
  return options;
}

/** Reported cases per week against the model's reported cases. */
export function compareChart(
  weeks: readonly CovidWeek[],
  model: RealVsModel['model'],
  fitTo: string,
  text: DataChartText,
): ChartOptions {
  return realVsModelChart(
    {
      weeks,
      real: weeks.map((w) => w.cases),
      model,
      fitTo,
      realName: text.t('data.reported'),
      modelName: text.t('data.model'),
      realColor: REAL,
      modelColor: text.colors.accent,
    },
    text,
  );
}

/** Reported deaths per week against the model's deaths. */
export function deathsChart(
  weeks: readonly CovidWeek[],
  model: RealVsModel['model'],
  fitTo: string,
  text: DataChartText,
): ChartOptions {
  return realVsModelChart(
    {
      weeks,
      real: weeks.map((w) => w.deaths),
      model,
      fitTo,
      realName: text.t('data.deathsReal'),
      modelName: text.t('data.deathsModel'),
      realColor: STATE_COLORS.D,
      modelColor: STATE_COLORS.I,
    },
    text,
  );
}

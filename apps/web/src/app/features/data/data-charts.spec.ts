import { CHART_COLORS } from '../../core/theme';
import type { CovidWeek } from './covid-model';
import { compareChart, type DataChartText, deathsChart, timelineChart } from './data-charts';

const text: DataChartText = {
  t: (key, params) => (params ? `${key}(${Object.values(params).join()})` : key),
  fmt: (value, style = 'int') => `${style}:${value}`,
  date: (iso) => `date:${iso}`,
  month: (iso) => `month:${iso}`,
  day: (iso) => `day:${iso}`,
  colors: CHART_COLORS.light,
};
const weeks = [
  { week: '2020-10-04', cases: 100, deaths: 2 },
  { week: '2020-10-11', cases: 220, deaths: 5 },
  { week: '2020-10-18', cases: 500, deaths: 9 },
] as CovidWeek[];
const model = { median: [90.4, 210.6], low: [50, 100], high: [150, 330] };

describe('Charts with the real data (FR-15)', () => {
  it('shows all weeks, deaths on their own axis, and the chosen window', () => {
    const chart = timelineChart(weeks, { from: '2020-10-04', to: '2020-10-11' }, text) as any;
    expect(chart.xAxis.data).toEqual(weeks.map((w) => w.week));
    expect(chart.series[0]).toMatchObject({ data: [100, 220, 500] });
    expect(chart.series[0].markArea.data).toEqual([[{ xAxis: '2020-10-04' }, { xAxis: '2020-10-11' }]]);
    expect(chart.series[1]).toMatchObject({ yAxisIndex: 1, data: [2, 5, 9] });
    expect((timelineChart(weeks, null, text) as any).series[0].markArea).toBeUndefined();
  });

  it('puts the model next to reality and leaves the weeks without a model empty', () => {
    const chart = compareChart(weeks, model, '2020-10-11', text) as any;
    expect(chart.legend.data).toEqual(['data.reported', 'data.model']);
    const data = Object.fromEntries(chart.series.map((s: any) => [s.id, s.data]));
    expect(data).toEqual({ real: [100, 220, 500], lo: [50, 100, null], hi: [100, 230, null], model: [90, 211, null] });
  });

  it('shows only reality until the model is ready', () => {
    const chart = deathsChart(weeks, null, '2020-10-11', text) as any;
    expect(chart.series).toHaveLength(1);
    expect(chart.series[0].data).toEqual([2, 5, 9]);
    expect(chart.legend.data).toEqual(['data.deathsReal']);
  });

  it('writes the week in the tooltip and skips empty values', () => {
    const { formatter } = (compareChart(weeks, model, '2020-10-11', text) as any).tooltip;
    const html = formatter([
      { axisValue: '2020-10-18', seriesName: 'Reported', marker: '•', value: 500 },
      { axisValue: '2020-10-18', seriesName: 'Model', marker: '•', value: null },
    ]);
    expect(html).toContain('data.weekEnding(date:2020-10-18)');
    expect(html).toContain('int:500');
    expect(html).not.toContain('Model');
    expect(formatter([])).toBe('');
  });
});

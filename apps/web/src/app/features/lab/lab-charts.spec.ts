import { runEnsemble } from '@viralnet/engine';
import { CHART_COLORS } from '../../core/theme';
import { type ChartText, mainChart, rtChart } from './lab-charts';

const text: ChartText = {
  t: (key, params) => (params ? `${key}(${Object.values(params).join()})` : key),
  fmt: (value, style = 'int') => `${style}:${value}`,
  colors: CHART_COLORS.dark,
};
const result = runEnsemble(
  { population: 10_000, initialInfected: 10, days: 60, seed: 1, disease: { r0: 3, incubationDays: 3, infectiousDays: 5, ifr: 0.01 }, interventions: [] },
  { runs: 8 },
);
const measures = [{ id: 'm', type: 'masks' as const, startDay: 10, endDay: 500 }];
const pin = { label: 'A', color: '#ff00ff', I: [1, 2, 3], peak: 3, deaths: 1 };
const series = (options: any, id: string) => options.series.find((s: any) => s.id === id);

describe('Lab charts', () => {
  it('shows the five states and the band around the infected', () => {
    const chart = mainChart(result, 'all', false, measures, [], text) as any;
    expect(chart.series.map((s: any) => s.id)).toEqual(['bandI_lo', 'bandI_hi', 'S', 'E', 'I', 'R', 'D']);
    expect(chart.legend.data).toEqual(['state.S', 'state.E', 'state.I', 'state.R', 'state.D']);
    // The upper part is drawn on top of the lower one, so together they reach the 90% line.
    const day = 25;
    expect(series(chart, 'bandI_lo').data[day][1] + series(chart, 'bandI_hi').data[day][1]).toBe(result.high.I[day]);
  });

  it('marks the days of a measure, but not after the end of the simulation', () => {
    const [from, to] = series(mainChart(result, 'all', false, measures, [], text), 'I').markArea.data[0];
    expect(from).toMatchObject({ xAxis: 10, name: 'iv.masks' });
    expect(to).toEqual({ xAxis: 60 });
  });

  it('leaves out values below 1 on a logarithmic scale, where they can not be drawn', () => {
    const chart = mainChart(result, 'active', true, [], [], text) as any;
    expect(chart.yAxis).toMatchObject({ type: 'log', min: 1 });
    for (const [, value] of [...series(chart, 'I').data, ...series(chart, 'new').data]) expect(value === null || value >= 1).toBe(true);
  });

  it('compares the current scenario with the pinned ones', () => {
    const chart = mainChart(result, 'compare', false, [], [pin], text) as any;
    expect(chart.legend.data).toEqual(['chart.current', 'chart.scenario(A)']);
    expect(series(chart, 'pin-A')).toMatchObject({ color: '#ff00ff', data: [[0, 1], [1, 2], [2, 3]] });
  });

  it('the tooltip names the day and hides the helper lines of the band', () => {
    const { formatter } = (mainChart(result, 'all', false, [], [], text) as any).tooltip;
    const html = formatter([
      { axisValue: 12, seriesName: 'Infected', marker: '•', value: [12, 340] },
      { axisValue: 12, seriesName: '_lo', marker: '', value: [12, 99] },
      { axisValue: 12, seriesName: 'Deaths', marker: '•', value: [12, null] },
      { axisValue: 12, seriesName: 'Small', marker: '•', value: 0.5 },
    ]);
    expect(html).toContain('chart.day(12)');
    expect(html).toContain('int:340');
    expect(html).toContain('dec2:0.5');
    expect(html).toContain('–');
    expect(html).not.toContain('_lo');
    expect(formatter([])).toBe('');
  });

  it('draws the line R = 1 on the chart of the reproduction number', () => {
    const chart = rtChart(result, text) as any;
    expect(series(chart, 'rt').data).toHaveLength(61);
    expect(series(chart, 'rt').markLine.data).toEqual([{ yAxis: 1 }]);
    expect([1, 1.5].map(chart.yAxis.axisLabel.formatter)).toEqual(['int:1', 'dec1:1.5']);
  });
});

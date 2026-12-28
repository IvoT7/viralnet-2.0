import { CHART_COLORS } from '../../core/theme';
import { dayBars, shortDate } from './activity-charts';

describe('Activity charts on the admin page (FR-18)', () => {
  it('stacks the kinds of games and shows a legend only when there is more than one', () => {
    const dates = ['2026-12-27', '2026-12-28'];
    const solo = { name: 'Solo', color: '#111111', values: [1, 2] };
    const versus = { name: 'Versus', color: '#222222', values: [0, 3] };

    const two = dayBars(dates, [solo, versus], CHART_COLORS.dark) as any;
    expect(two.xAxis.data).toEqual(['27.12.', '28.12.']);
    expect(two.legend.show).toBe(true);
    expect(two.series.map((s: any) => [s.name, s.stack, s.data])).toEqual([
      ['Solo', 'day', [1, 2]],
      ['Versus', 'day', [0, 3]],
    ]);

    expect((dayBars(dates, [solo], CHART_COLORS.light) as any).legend.show).toBe(false);
  });

  it('writes a date the short way', () => {
    expect(shortDate('2026-01-05')).toBe('05.01.');
  });
});

import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ChartStub } from '../../../testing/stubs';
import { CHART_COLORS } from '../../core/theme';
import { Chart } from '../../shared/chart';
import { ActivityCharts, dayBars, shortDate } from './activity-charts';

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

  it('shows both charts and the same numbers as a table, without the empty days', () => {
    TestBed.overrideComponent(ActivityCharts, { remove: { imports: [Chart] }, add: { imports: [ChartStub] } });
    const fixture = TestBed.createComponent(ActivityCharts);
    const page = fixture.nativeElement as HTMLElement;
    const quiet = { date: '2026-12-26', users: 0, games: 0, multiplayer: 0 };
    fixture.componentRef.setInput('days', [quiet]);
    TestBed.tick();
    expect(page.querySelector('vn-chart, table')).toBeNull();

    fixture.componentRef.setInput('days', [quiet, { date: '2026-12-27', users: 2, games: 5, multiplayer: 1 }]);
    TestBed.tick();
    const charts = fixture.debugElement.queryAll(By.directive(ChartStub)).map((c) => (c.componentInstance as ChartStub).options() as any);
    expect(charts.map((c) => c.series.map((s: any) => s.data))).toEqual([[[0, 2]], [[0, 5], [0, 1]]]);
    const rows = [...page.querySelectorAll('tbody tr')].map((row) => [...row.children].map((cell) => cell.textContent!.trim()));
    expect(rows).toEqual([['27.12.', '2', '5', '1']]);
  });

  it('writes a date the short way', () => {
    expect(shortDate('2026-01-05')).toBe('05.01.');
  });
});

import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import type { Grade } from '@viralnet/engine';
import { ChartStub } from '../../../testing/stubs';
import { I18n } from '../../core/i18n/i18n';
import { Chart } from '../../shared/chart';
import { gameStats, ProfileStats } from './profile-stats';

const game = (pathogen: string, score: number, grade: Grade, day: number) => ({
  pathogen,
  score,
  grade,
  livesSaved: 100,
  createdAt: `2026-12-${day}T10:00:00.000Z`,
});

describe('Statistics on the profile (FR-02)', () => {
  it('counts averages, the best game per disease and the scores in the order they were played', () => {
    // The server sends the newest game first.
    const stats = gameStats([
      game('covid19', 720, 'A', 28),
      game('ebola', 900, 'S', 27),
      game('covid19', 410, 'C', 26),
      game('covid19', 200, 'D', 25),
    ])!;
    expect(stats).toMatchObject({ count: 4, averageScore: 558, livesSaved: 400, scores: [200, 410, 900, 720] });
    // The same grade a game with 558 points gets.
    expect(stats.averageGrade).toBe('B');
    expect(stats.best.score).toBe(900);
    expect(stats.perDisease.map((g) => [g.pathogen, g.score])).toEqual([
      ['ebola', 900],
      ['covid19', 720],
    ]);
  });

  it('has nothing to show without games', () => {
    expect(gameStats([])).toBeNull();
  });

  it('shows the numbers, and the chart only from the second game', () => {
    TestBed.overrideComponent(ProfileStats, { remove: { imports: [Chart] }, add: { imports: [ChartStub] } });
    TestBed.inject(I18n).set('en');
    const fixture = TestBed.createComponent(ProfileStats);
    const page = fixture.nativeElement as HTMLElement;
    const show = (games: ReturnType<typeof game>[]) => {
      fixture.componentRef.setInput('games', games);
      TestBed.tick();
      return fixture.debugElement.query(By.directive(ChartStub))?.componentInstance as ChartStub | undefined;
    };
    show([]);
    expect(page.textContent!.trim()).toBe('');

    expect(show([game('ebola', 900, 'S', 27)])).toBeUndefined();
    expect([...page.querySelectorAll('.kpi-value')].map((x) => x.textContent)).toEqual(['1', '900', '900', '100']);

    // A disease that an admin added and then deleted has no name any more.
    const chart = show([game('gone', 300, 'D', 28), game('ebola', 900, 'S', 27)])!;
    expect((chart.options() as any).series[0].data).toEqual([900, 300]);
    expect(chart.label()).toMatch(/900.*300.*900/);
    expect([...page.querySelectorAll('li')].map((x) => x.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['Ebola900 · S', 'gone300 · D']);
    expect(page.querySelector<HTMLElement>('.bar span')!.style.width).toBe('90%');
  });
});

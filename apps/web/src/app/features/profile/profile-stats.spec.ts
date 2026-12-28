import type { Grade } from '@viralnet/engine';
import { gameStats } from './profile-stats';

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
});

import { dailyDate, dayBefore } from '@viralnet/engine';
import { InMemoryAchievementStore } from '../achievements/achievement.store.js';
import { InMemoryLeaderboardStore } from '../leaderboard/leaderboard.store.js';
import { InMemoryGameRecordStore } from '../multiplayer/game-record.store.js';
import { InMemoryScenarioStore } from '../scenarios/scenario.store.js';
import { InMemoryUserStore } from '../users/user.store.js';
import { ActivityService } from './activity.service.js';

const config = {
  population: 1000,
  initialInfected: 1,
  days: 10,
  disease: { r0: 2, incubationDays: 3, infectiousDays: 5, ifr: 0.01 },
  interventions: [],
};

describe('ActivityService (admin overview, FR-18)', () => {
  it('counts users, scenarios, runs, games and achievements', async () => {
    const users = new InMemoryUserStore();
    const scenarios = new InMemoryScenarioStore();
    const games = new InMemoryLeaderboardStore(async () => 'Tester');
    const achievements = new InMemoryAchievementStore();
    const multiplayer = new InMemoryGameRecordStore();
    const service = new ActivityService(users, scenarios, games, achievements, multiplayer);

    const ana = await users.insert({ email: 'ana@x.test', displayName: 'Ana', passwordHash: 'h', role: 'admin' });
    await users.insert({ email: 'boris@x.test', displayName: 'Boris', passwordHash: 'h', role: 'user' });
    const s = await scenarios.insert({ name: 'A', shareCode: 'a', pathogen: null, ownerId: ana.id, config });
    await scenarios.insertRun(s.id, 50, {});
    await scenarios.insertRun(s.id, 20, {});
    await games.insert({
      userId: ana.id,
      difficulty: 'easy',
      pathogen: 'covid19',
      originCityId: 'skopje',
      seed: 1,
      moves: [],
      score: 500,
      grade: 'C',
      deaths: 1,
      livesSaved: 2,
      days: 180,
      endReason: 'time',
    });
    await achievements.award(ana.id, ['first_game']);

    const audience = await multiplayer.start('covid19', [{ userId: ana.id, side: 'ministry' }], 'audience');
    await multiplayer.finish(audience, [{ userId: ana.id, score: 700 }]);
    // Still running, so not counted.
    await multiplayer.start('covid19', [{ userId: ana.id, side: 'ministry' }], 'audience');

    const { days, ...now } = await service.overview();
    expect(now).toEqual({
      users: { total: 2, lastWeek: 2, admins: 1 },
      scenarios: { total: 1, lastWeek: 1 },
      runs: { total: 2, lastWeek: 2 },
      games: { total: 1, lastWeek: 1 },
      multiplayer: { total: 1, lastWeek: 1 },
      achievements: { total: 1 },
    });

    // The chart: 30 days, today last, the quiet days with zeros.
    expect(days).toHaveLength(30);
    expect(days[29]).toEqual({ date: dailyDate(new Date()), users: 2, games: 1, multiplayer: 1 });
    expect(days[28]).toEqual({ date: dayBefore(days[29].date), users: 0, games: 0, multiplayer: 0 });

    // Eight days later nothing is from "this week" any more.
    const later = await service.overview(new Date(Date.now() + 8 * 24 * 60 * 60 * 1000));
    expect(later.users).toEqual({ total: 2, lastWeek: 0, admins: 1 });
    expect(later.games.lastWeek).toBe(0);
    expect(later.days[21]).toMatchObject({ date: days[29].date, users: 2, games: 1 });
    const muchLater = await service.overview(new Date(Date.now() + 40 * 24 * 60 * 60 * 1000));
    expect(muchLater.days.every((d) => d.users + d.games + d.multiplayer === 0)).toBe(true);
  });
});

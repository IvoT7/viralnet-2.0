import { PATHOGENS } from '@viralnet/engine';
import { randomUUID } from 'node:crypto';
import { InMemoryLeaderboardStore, type NewLeaderboardEntry } from '../leaderboard/leaderboard.store.js';
import { InMemoryScenarioStore } from '../scenarios/scenario.store.js';
import { InMemoryAchievementStore } from './achievement.store.js';
import { ACHIEVEMENT_IDS, earnedIds, type PlayerStats } from './achievements.js';
import { AchievementsService } from './achievements.service.js';

type Game = PlayerStats['games'][number];
const game = (patch: Partial<Game> = {}): Game => ({
  difficulty: 'normal',
  pathogen: 'covid19',
  grade: 'C',
  livesSaved: 10,
  endReason: 'time',
  ...patch,
});

describe('achievement rules', () => {
  it('a new player has none', () => {
    expect(earnedIds({ games: [], scenarios: 0 })).toEqual([]);
  });

  it('checks each rule', () => {
    const has = (games: Game[], scenarios = 0) => earnedIds({ games, scenarios });
    expect(has([game()])).toEqual(['first_game']);
    expect(has([game({ endReason: 'contained' })])).toContain('contained');
    expect(has([game({ grade: 'S' })])).toContain('grade_s');
    expect(has([game({ difficulty: 'hard', grade: 'A' })])).toContain('hard_a');
    expect(has([game({ difficulty: 'normal', grade: 'A' })])).not.toContain('hard_a');
    expect(has([game({ livesSaved: 1000 })])).toContain('lives_1000');
    expect(has([game({ livesSaved: 999 })])).not.toContain('lives_1000');
    expect(has([], 1)).toEqual(['first_scenario']);
    expect(has([], 5)).toEqual(['first_scenario', 'five_scenarios']);
  });

  it('needs a game with every disease for all_diseases', () => {
    const all = PATHOGENS.map((p) => game({ pathogen: p.id }));
    expect(earnedIds({ games: all, scenarios: 0 })).toContain('all_diseases');
    expect(earnedIds({ games: all.slice(1), scenarios: 0 })).not.toContain('all_diseases');
  });
});

describe('AchievementsService', () => {
  const entry = (userId: string, patch: Partial<NewLeaderboardEntry> = {}): NewLeaderboardEntry => ({
    userId,
    difficulty: 'normal',
    pathogen: 'covid19',
    originCityId: 'skopje',
    seed: 1,
    moves: [],
    score: 500,
    grade: 'C',
    deaths: 10,
    livesSaved: 20,
    days: 180,
    endReason: 'time',
    ...patch,
  });

  function setup() {
    const games = new InMemoryLeaderboardStore(async () => 'Tester');
    const scenarios = new InMemoryScenarioStore();
    const service = new AchievementsService(new InMemoryAchievementStore(), games, scenarios);
    return { games, scenarios, service };
  }

  it('lists every achievement in a fixed order, none earned at first', async () => {
    const { service } = setup();
    const list = await service.mine(randomUUID());
    expect(list.map((a) => a.id)).toEqual(ACHIEVEMENT_IDS);
    expect(list.every((a) => !a.earned && a.earnedAt === null && !a.isNew)).toBe(true);
  });

  it('awards new achievements once and keeps the date', async () => {
    const { games, service } = setup();
    const ana = randomUUID();
    await games.insert(entry(ana, { endReason: 'contained' }));

    const first = await service.mine(ana);
    const contained = first.find((a) => a.id === 'contained')!;
    expect(contained).toMatchObject({ earned: true, isNew: true });
    expect(first.filter((a) => a.isNew).map((a) => a.id)).toEqual(['first_game', 'contained']);

    const again = await service.mine(ana);
    expect(again.find((a) => a.id === 'contained')).toMatchObject({ earned: true, isNew: false, earnedAt: contained.earnedAt });
  });

  it("counts the player's own saved scenarios", async () => {
    const { scenarios, service } = setup();
    const ana = randomUUID();
    const config = { population: 1000, initialInfected: 1, days: 10, disease: { r0: 2, incubationDays: 3, infectiousDays: 5, ifr: 0.01 }, interventions: [] };
    await scenarios.insert({ name: 'Other', shareCode: 'x', pathogen: null, ownerId: randomUUID(), config });
    expect((await service.mine(ana)).find((a) => a.id === 'first_scenario')?.earned).toBe(false);
    await scenarios.insert({ name: 'Mine', shareCode: 'y', pathogen: null, ownerId: ana, config });
    expect((await service.mine(ana)).find((a) => a.id === 'first_scenario')?.earned).toBe(true);
  });
});

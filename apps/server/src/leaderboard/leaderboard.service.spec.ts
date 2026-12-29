import { createGame, dailyChallenge, dayBefore, getPathogen, type GameMove, scoreGame, stepGame, togglePolicy } from '@viralnet/engine';
import { randomUUID } from 'node:crypto';
import { InMemoryLeaderboardStore } from './leaderboard.store.js';
import { LeaderboardService, MAX_MOVES, parseSubmission } from './leaderboard.service.js';

const setup = { pathogenId: 'covid19', originCityId: 'bitola', difficulty: 'normal' as const, seed: 1234 };
const moves: GameMove[] = [
  { day: 0, policyId: 'masks' },
  { day: 0, policyId: 'testing' },
  { day: 20, policyId: 'campaign' },
  { day: 60, policyId: 'vaccination' },
];

/** What the browser would show at the end of this game. */
function playedScore(list: GameMove[]) {
  const game = createGame({
    disease: getPathogen(setup.pathogenId),
    originCityId: setup.originCityId,
    difficulty: setup.difficulty,
    seed: setup.seed,
  });
  let next = 0;
  while (game.status === 'running') {
    while (next < list.length && list[next].day === game.world.day) togglePolicy(game, list[next++].policyId);
    stepGame(game);
  }
  return scoreGame(game);
}

describe('LeaderboardService (FR-10)', () => {
  let service: LeaderboardService;
  let store: InMemoryLeaderboardStore;
  beforeEach(() => {
    store = new InMemoryLeaderboardStore(async () => 'Tester');
    service = new LeaderboardService(store);
  });

  it('replays the game and saves the same score the player saw', async () => {
    const result = await service.submit({ ...setup, moves }, randomUUID());
    const expected = playedScore(moves);
    expect(result.entry.score).toBe(expected.score);
    expect(result.entry.grade).toBe(expected.grade);
    expect(result.entry.deaths).toBe(expected.deaths);
    expect(result).toMatchObject({ rank: 1, best: true });
  });

  it('scores the moves it gets, so a changed move list does not keep its score', async () => {
    const honest = await service.submit({ ...setup, moves }, randomUUID());
    const changed = await service.submit({ ...setup, moves: moves.slice(0, 1) }, randomUUID());
    expect(changed.entry.score).toBe(playedScore(moves.slice(0, 1)).score);
    expect(changed.entry.score).not.toBe(honest.entry.score);
  });

  it('refuses to show a game that plays out differently with the rules of today', async () => {
    const { entry } = await service.submit({ ...setup, moves }, randomUUID());
    expect(await service.replay(entry.id)).toEqual({ ...entry, moves });
    const { id: _id, displayName: _name, createdAt: _date, ...same } = entry;
    const old = await store.insert({ ...same, score: entry.score - 1, moves });
    await expect(service.replay(old.id)).rejects.toThrow('older rules');
  });

  it('ignores any score sent by the browser', async () => {
    const result = await service.submit({ ...setup, moves, score: 1000, grade: 'S' }, randomUUID());
    expect(result.entry.score).toBe(playedScore(moves).score);
  });

  it('rejects moves the game would refuse', async () => {
    await expect(service.submit({ ...setup, moves: [{ day: 5, policyId: 'vaccination' }] }, 'u')).rejects.toThrow(
      'Move 1 is not possible: that measure was not available yet',
    );
    await expect(
      service.submit({ ...setup, moves: [{ day: 9, policyId: 'masks' }, { day: 3, policyId: 'schools' }] }, 'u'),
    ).rejects.toThrow('Move 2 is not possible: the moves are not in order of days');
  });

  it('tells the player whether a new game is their best and where they stand', async () => {
    const ana = randomUUID();
    const [better, worse] = playedScore(moves).score > playedScore([]).score ? [moves, []] : [[], moves];
    expect((await service.submit({ ...setup, moves: better }, ana)).best).toBe(true);
    const second = await service.submit({ ...setup, moves: worse }, ana);
    expect(second).toMatchObject({ best: false, rank: 1 });
    const boris = await service.submit({ ...setup, moves: worse }, randomUUID());
    expect(boris).toMatchObject({ best: true, rank: 2 });
    expect(await service.top('normal', undefined)).toHaveLength(2);
  });

  describe('daily challenge', () => {
    const { date, ...today } = dailyChallenge('2026-12-27');
    const { date: _date, ...yesterday } = dailyChallenge(dayBefore(date));

    beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-27T12:00:00Z') }));
    afterEach(() => void vi.useRealTimers());

    it('ranks a game with the setup and seed of the day among the other tries of that day', async () => {
      // A normal game on the same difficulty is not part of the challenge.
      expect((await service.submit({ ...setup, moves }, randomUUID())).daily).toBeNull();
      const ana = await service.submit({ ...today, moves: [] }, randomUUID());
      expect(ana.daily).toEqual({ date: '2026-12-27', rank: 1 });
      const boris = await service.submit({ ...today, moves: [] }, randomUUID());
      expect(boris.daily).toEqual({ date: '2026-12-27', rank: 2 });
      expect((await service.daily()).map((e) => e.id)).toEqual([ana.entry.id, boris.entry.id]);
    });

    it('counts a game that was started before midnight for yesterday', async () => {
      const result = await service.submit({ ...yesterday, moves: [] }, randomUUID());
      expect(result.daily).toEqual({ date: '2026-12-26', rank: 1 });
      expect(await service.daily('2026-12-27')).toEqual([]);
      expect(await service.daily('2026-12-26')).toHaveLength(1);
    });

    it('is not fooled by another disease, city or difficulty with the same seed', async () => {
      const other = today.originCityId === 'ohrid' ? 'bitola' : 'ohrid';
      expect((await service.submit({ ...today, originCityId: other, moves: [] }, randomUUID())).daily).toBeNull();
      expect((await service.submit({ ...today, difficulty: 'easy', moves: [] }, randomUUID())).daily).toBeNull();
      expect(await service.daily()).toEqual([]);
    });

    it('refuses a date that does not exist', async () => {
      await expect(service.daily('2026-02-30')).rejects.toThrow('real date');
      await expect(service.daily('today')).rejects.toThrow('real date');
    });
  });

  it('checks the list query', async () => {
    await expect(service.top('impossible', undefined)).rejects.toThrow('difficulty');
    await expect(service.top('easy', '0')).rejects.toThrow('limit');
    await expect(service.top('easy', '101')).rejects.toThrow('limit');
    await expect(service.top(undefined, '5')).resolves.toEqual([]);
  });
});

describe('parseSubmission', () => {
  const bad = (patch: object) => () => parseSubmission({ ...setup, moves, ...patch });

  it('accepts a normal game', () => {
    expect(parseSubmission({ ...setup, moves })).toEqual({ ...setup, moves });
  });

  it('rejects unknown setups and broken moves', () => {
    expect(() => parseSubmission(null)).toThrow('JSON');
    expect(bad({ pathogenId: 'zombie' })).toThrow('Unknown disease');
    expect(bad({ originCityId: 'paris' })).toThrow('Unknown starting city');
    expect(bad({ difficulty: 'nightmare' })).toThrow('difficulty');
    expect(bad({ seed: 1.5 })).toThrow('seed');
    expect(bad({ seed: -1 })).toThrow('seed');
    expect(bad({ seed: '42' })).toThrow('seed');
    expect(bad({ moves: 'masks' })).toThrow('list');
    expect(bad({ moves: [{ day: 181, policyId: 'masks' }] })).toThrow('Move 1: day');
    expect(bad({ moves: [{ day: 3, policyId: 'teleport' }] })).toThrow('Move 1: unknown measure');
    expect(bad({ moves: Array.from({ length: MAX_MOVES + 1 }, () => ({ day: 0, policyId: 'masks' })) })).toThrow(
      `at most ${MAX_MOVES}`,
    );
  });
});

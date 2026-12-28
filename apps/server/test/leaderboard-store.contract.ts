import type { LeaderboardStore, NewLeaderboardEntry } from '../src/leaderboard/leaderboard.store.js';

/**
 * Same tests for the PostgreSQL and the in-memory leaderboard store. A real database
 * can hold other games too, so the checks only look at the players made here.
 */
export function describeLeaderboardStore(
  name: string,
  makeStore: () => LeaderboardStore,
  /** Creates a user with this display name and returns the id. */
  makeUser: (displayName: string) => Promise<string>,
) {
  describe(`${name} leaderboard store`, () => {
    let store: LeaderboardStore;
    let created: string[] = [];

    const game = (userId: string, score: number, extra: Partial<NewLeaderboardEntry> = {}): NewLeaderboardEntry => ({
      userId,
      difficulty: 'hard',
      pathogen: 'covid19',
      originCityId: 'skopje',
      seed: 7,
      moves: [{ day: 0, policyId: 'masks' }],
      score,
      grade: 'B',
      deaths: 100,
      livesSaved: 50,
      days: 180,
      endReason: 'time',
      ...extra,
    });
    const add = async (entry: NewLeaderboardEntry) => {
      const stored = await store.insert(entry);
      created.push(stored.id);
      return stored;
    };
    const mine = async (users: string[]) => (await store.top('hard', 1000)).filter((e) => users.includes(e.userId));

    beforeEach(() => {
      store = makeStore();
    });

    afterEach(async () => {
      for (const id of created) await store.delete(id);
      created = [];
    });

    it('saves a game with the player name and without the moves', async () => {
      const ana = await makeUser('Ана');
      const entry = await add(game(ana, 640));
      expect(entry.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(entry.displayName).toBe('Ана');
      expect(entry.score).toBe(640);
      expect(Number.isNaN(Date.parse(entry.createdAt))).toBe(false);
      expect(entry).not.toHaveProperty('moves');
    });

    it('finds one game with its moves', async () => {
      const ana = await makeUser('Ana');
      const moves = [
        { day: 0, policyId: 'masks' as const },
        { day: 12, policyId: 'testing' as const },
      ];
      const entry = await add(game(ana, 640, { moves }));
      expect(await store.find(entry.id)).toEqual({ ...entry, moves });
      expect(await store.find('00000000-0000-4000-8000-000000000000')).toBeNull();
      expect(await store.find('not-a-game')).toBeNull();
    });

    it("lists each player's best game, best first", async () => {
      const ana = await makeUser('Ana');
      const boris = await makeUser('Boris');
      await add(game(ana, 500));
      const anaBest = await add(game(ana, 700));
      const borisBest = await add(game(boris, 600));
      await add(game(boris, 300));
      expect((await mine([ana, boris])).map((e) => e.id)).toEqual([anaBest.id, borisBest.id]);
    });

    it('breaks a tie with fewer deaths, then the earlier game', async () => {
      const ana = await makeUser('Ana');
      const boris = await makeUser('Boris');
      const vesna = await makeUser('Vesna');
      const early = await add(game(ana, 650, { deaths: 80 }));
      const late = await add(game(boris, 650, { deaths: 80 }));
      const fewer = await add(game(vesna, 650, { deaths: 20 }));
      expect((await mine([ana, boris, vesna])).map((e) => e.id)).toEqual([fewer.id, early.id, late.id]);
    });

    it('keeps the difficulties apart and respects the limit', async () => {
      const ana = await makeUser('Ana');
      await add(game(ana, 900, { difficulty: 'easy' }));
      expect(await mine([ana])).toEqual([]);
      await add(game(ana, 400));
      expect(await store.top('hard', 1)).toHaveLength(1);
    });

    it('can list only the games of one exact outbreak (daily challenge)', async () => {
      const ana = await makeUser('Ana');
      const boris = await makeUser('Boris');
      const outbreak = { pathogen: 'sars', originCityId: 'ohrid', seed: 123_456_789 };
      await add(game(ana, 900));
      await add(game(ana, 800, { ...outbreak, originCityId: 'bitola' }));
      const second = await add(game(ana, 500, outbreak));
      const first = await add(game(boris, 600, outbreak));
      const list = (await store.top('hard', 1000, outbreak)).filter((e) => [ana, boris].includes(e.userId));
      expect(list.map((e) => e.id)).toEqual([first.id, second.id]);
    });

    it("lists all of one player's games, newest first", async () => {
      const ana = await makeUser('Ana');
      const boris = await makeUser('Boris');
      const first = await add(game(ana, 300));
      await add(game(boris, 900));
      const second = await add(game(ana, 700, { difficulty: 'easy' }));
      const games = await store.listByUser(ana);
      expect(games.map((e) => e.id)).toEqual([second.id, first.id]);
      expect(games[0]).not.toHaveProperty('moves');
      expect(await store.listByUser('not-a-user')).toEqual([]);
      const everyone = (await store.listAll()).filter((e) => [ana, boris].includes(e.userId));
      expect(everyone).toHaveLength(3);
      expect(everyone[0].id).toBe(second.id);
    });

    it('deletes a game', async () => {
      const ana = await makeUser('Ana');
      const entry = await add(game(ana, 500));
      await store.delete(entry.id);
      expect(await mine([ana])).toEqual([]);
    });
  });
}

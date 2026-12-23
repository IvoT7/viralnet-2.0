import type { AchievementStore } from '../src/achievements/achievement.store.js';

/** Same tests for the PostgreSQL and the in-memory achievement store. */
export function describeAchievementStore(name: string, makeStore: () => AchievementStore, makeUser: () => Promise<string>) {
  describe(`${name} achievement store`, () => {
    let store: AchievementStore;
    beforeEach(() => {
      store = makeStore();
    });

    it('saves earned achievements with a date and keeps the first date', async () => {
      const ana = await makeUser();
      expect(await store.earned(ana)).toEqual([]);
      await store.award(ana, ['first_game']);
      const [first] = await store.earned(ana);
      expect(first.id).toBe('first_game');
      expect(Number.isNaN(Date.parse(first.earnedAt))).toBe(false);

      await store.award(ana, ['first_game', 'contained']);
      const all = await store.earned(ana);
      expect(all.map((e) => e.id).sort()).toEqual(['contained', 'first_game']);
      expect(all.find((e) => e.id === 'first_game')?.earnedAt).toBe(first.earnedAt);
    });

    it('keeps players apart', async () => {
      const ana = await makeUser();
      const boris = await makeUser();
      await store.award(ana, ['grade_s']);
      expect(await store.earned(boris)).toEqual([]);
    });
  });
}

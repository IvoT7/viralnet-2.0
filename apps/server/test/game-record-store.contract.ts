import type { GameRecordStore } from '../src/multiplayer/game-record.store.js';

/** Same tests for the PostgreSQL and the in-memory store of Virus vs Ministry games. */
export function describeGameRecordStore(name: string, makeStore: () => GameRecordStore, makeUser: () => Promise<string>) {
  describe(`${name} game record store`, () => {
    it('saves a game with its players and moves, then the scores', async () => {
      const store = makeStore();
      const ana = await makeUser();
      const boris = await makeUser();
      const id = await store.start('covid19', [
        { userId: ana, side: 'ministry' },
        { userId: boris, side: 'virus' },
      ]);
      expect((await store.find(id))?.status).toBe('running');

      await store.addEvent(id, 0, { side: 'ministry', type: 'policy', policyId: 'masks' });
      await store.addEvent(id, 12, { side: 'virus', type: 'outbreak', cityId: 'ohrid' });
      await store.finish(id, [
        { userId: ana, score: 640 },
        { userId: boris, score: 360 },
      ]);

      const record = await store.find(id);
      expect(record).toMatchObject({ mode: 'versus', status: 'finished', pathogen: 'covid19' });
      expect(record?.players.sort((a, b) => a.side.localeCompare(b.side))).toEqual([
        { userId: ana, side: 'ministry', score: 640 },
        { userId: boris, side: 'virus', score: 360 },
      ]);
      expect(record?.events.map((e) => e.day)).toEqual([0, 12]);
      expect(record?.events[1].action).toEqual({ side: 'virus', type: 'outbreak', cityId: 'ohrid' });

      await store.delete(id);
      expect(await store.find(id)).toBeNull();
      expect(await store.find('not-an-id')).toBeNull();
    });

    it('saves an audience game with only its host', async () => {
      const store = makeStore();
      const host = await makeUser();
      const id = await store.start('covid19', [{ userId: host, side: 'ministry' }], 'audience');
      await store.addEvent(id, 10, { type: 'count', voters: 12, on: ['masks'] });
      await store.finish(id, [{ userId: host, score: 700 }]);
      expect(await store.find(id)).toMatchObject({
        mode: 'audience',
        status: 'finished',
        players: [{ userId: host, side: 'ministry', score: 700 }],
        events: [{ day: 10, action: { type: 'count', voters: 12, on: ['masks'] } }],
      });
      await store.delete(id);
    });
  });
}

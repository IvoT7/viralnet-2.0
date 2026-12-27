import type { GameRecordStore } from '../src/multiplayer/game-record.store.js';

/** Same tests for the PostgreSQL and the in-memory store of Virus vs Ministry games. */
export function describeGameRecordStore(name: string, makeStore: () => GameRecordStore, makeUser: (displayName: string) => Promise<string>) {
  describe(`${name} game record store`, () => {
    it('saves a game with its players and moves, then the scores', async () => {
      const store = makeStore();
      const ana = await makeUser('Test');
      const boris = await makeUser('Test');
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
      const host = await makeUser('Test');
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

    it('lists the finished games of a player with the names, newest first', async () => {
      const store = makeStore();
      const ana = await makeUser('Ана');
      const boris = await makeUser('Борис');
      const versus = await store.start('sars', [
        { userId: ana, side: 'ministry' },
        { userId: boris, side: 'virus' },
      ]);
      await store.addEvent(versus, 3, { side: 'ministry', type: 'policy', policyId: 'masks' });
      await store.finish(versus, [
        { userId: ana, score: 640 },
        { userId: boris, score: 360 },
      ]);
      // Created a moment later, so the order is certain.
      await new Promise((resolve) => setTimeout(resolve, 5));
      const audience = await store.start('covid19', [{ userId: ana, side: 'ministry' }], 'audience');
      await store.addEvent(audience, 0, { type: 'count', voters: 12, on: [] });
      await store.addEvent(audience, 10, { type: 'count', voters: 9, on: ['masks'] });
      await store.finish(audience, [{ userId: ana, score: 700 }]);
      const running = await store.start('covid19', [{ userId: ana, side: 'ministry' }], 'audience');

      const games = await store.listByUser(ana);
      expect(games.map((g) => g.id)).toEqual([audience, versus]);
      expect(games[0]).toMatchObject({ mode: 'audience', pathogen: 'covid19', voters: 12 });
      expect(games[1]).toMatchObject({ mode: 'versus', pathogen: 'sars', voters: 0 });
      expect(games[1].players.map((p) => `${p.displayName}: ${p.score}`).sort()).toEqual(['Ана: 640', 'Борис: 360']);
      expect((await store.listByUser(boris)).map((g) => g.id)).toEqual([versus]);
      expect(await store.listByUser('not-a-user')).toEqual([]);

      const dates = await store.finishedDates();
      expect(dates).toEqual(expect.arrayContaining(games.map((g) => g.createdAt)));
      for (const id of [versus, audience, running]) await store.delete(id);
    });
  });
}

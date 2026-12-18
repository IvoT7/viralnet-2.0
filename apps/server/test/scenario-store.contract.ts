import type { ScenarioConfig } from '@viralnet/engine';
import type { ScenarioStore } from '../src/scenarios/scenario.store.js';

const config: ScenarioConfig = {
  population: 100000,
  initialInfected: 10,
  days: 120,
  seed: 7,
  disease: { r0: 2.5, incubationDays: 5, infectiousDays: 7, ifr: 0.005 },
  interventions: [{ id: 'masks-0', type: 'masks', startDay: 10, endDay: 90 }],
};

/**
 * The same tests for every ScenarioStore, so the PostgreSQL store behaves exactly
 * like the in-memory one (the Phase 0 contract).
 */
export function describeScenarioStore(name: string, makeStore: () => Promise<ScenarioStore> | ScenarioStore) {
  describe(`${name} scenario store`, () => {
    let store: ScenarioStore;
    let created: string[] = [];
    const code = () => Math.random().toString(16).slice(2, 10);
    const add = async (name: string, shareCode = code()) => {
      const scenario = await store.insert({ name, shareCode, config });
      created.push(scenario.id);
      return scenario;
    };

    beforeEach(async () => {
      store = await makeStore();
    });

    // Leave a real database as it was.
    afterEach(async () => {
      for (const id of created) await store.delete(id);
      created = [];
    });

    it('inserts and finds by id and by share code, keeping the config intact', async () => {
      const shareCode = code();
      const scenario = await add('Contract', shareCode);
      expect(scenario.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(Number.isNaN(Date.parse(scenario.createdAt))).toBe(false);
      expect((await store.find(scenario.id))?.config).toEqual(config);
      expect((await store.find(shareCode))?.id).toBe(scenario.id);
    });

    it('returns null for unknown ids and share codes', async () => {
      expect(await store.find('00000000-0000-4000-8000-000000000000')).toBeNull();
      expect(await store.find('nope1234')).toBeNull();
    });

    it('lists newest first', async () => {
      const first = await add('First');
      await new Promise((r) => setTimeout(r, 5));
      const second = await add('Second');
      const ids = (await store.list()).map((s) => s.id);
      expect(ids.indexOf(second.id)).toBeLessThan(ids.indexOf(first.id));
    });

    it('deletes', async () => {
      const gone = await add('Gone');
      await store.delete(gone.id);
      expect(await store.find(gone.id)).toBeNull();
    });
  });
}

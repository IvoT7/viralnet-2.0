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
export function describeScenarioStore(
  name: string,
  makeStore: () => Promise<ScenarioStore> | ScenarioStore,
  /** Returns the id of an existing user (the database checks the foreign key). */
  makeUser: () => Promise<string>,
) {
  describe(`${name} scenario store`, () => {
    let store: ScenarioStore;
    let created: string[] = [];
    const code = () => Math.random().toString(16).slice(2, 10);
    const add = async (name: string, shareCode = code(), pathogen: string | null = null, ownerId: string | null = null) => {
      const scenario = await store.insert({ name, shareCode, pathogen, ownerId, config });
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

    it('keeps the disease preset the scenario started from', async () => {
      const withPreset = await add('Measles', code(), 'measles');
      const custom = await add('Custom');
      expect((await store.find(withPreset.id))?.pathogen).toBe('measles');
      expect((await store.find(custom.id))?.pathogen).toBeNull();
    });

    it('saves run history per scenario and deletes it with the scenario', async () => {
      const scenario = await add('With runs');
      await store.insertRun(scenario.id, 10, { deaths: { median: 1 } });
      await new Promise((r) => setTimeout(r, 5));
      const latest = await store.insertRun(scenario.id, 20, { deaths: { median: 2 } });
      const runs = await store.listRuns(scenario.id);
      expect(runs.map((r) => r.runs)).toEqual([20, 10]);
      expect(runs[0].id).toBe(latest.id);
      expect(runs[0].results).toEqual({ deaths: { median: 2 } });
      await store.delete(scenario.id);
      expect(await store.listRuns(scenario.id)).toEqual([]);
    });

    it('lists only the scenarios of one owner', async () => {
      const ana = await makeUser();
      const boris = await makeUser();
      const mine = await add('Ana 1', code(), null, ana);
      await add('Boris 1', code(), null, boris);
      await add('Guest');
      const list = await store.listByOwner(ana);
      expect(list.map((s) => s.id)).toEqual([mine.id]);
      expect(list[0].ownerId).toBe(ana);
      expect(await store.listByOwner('not-a-user')).toEqual([]);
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

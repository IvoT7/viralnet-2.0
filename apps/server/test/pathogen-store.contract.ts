import { PATHOGENS } from '@viralnet/engine';
import { type PathogenStore, playablePathogens } from '../src/admin/pathogen.store.js';

/** Same tests for the PostgreSQL and the in-memory pathogen store (admin page, FR-16). */
export function describePathogenStore(name: string, makeStore: () => PathogenStore) {
  describe(`${name} pathogen store`, () => {
    let store: PathogenStore;
    let created: number[] = [];
    const unique = () => `Test ${Math.random().toString(16).slice(2, 8)}`;

    beforeEach(() => {
      store = makeStore();
    });
    afterEach(async () => {
      for (const id of created) await store.delete(id);
      created = [];
    });

    it('lists the engine presets as read-only', async () => {
      const covid = (await store.list()).find((p) => p.slug === 'covid19');
      expect(covid).toMatchObject({ preset: true, name: 'COVID-19', incubationDays: 5, infectiousDays: 7, mortalityRate: 0.006 });
      expect(covid?.beta).toBeCloseTo(2.8 / 7);
    });

    it('adds, changes and deletes a disease of its own', async () => {
      const name = unique();
      const added = await store.create(`custom-${name.slice(5)}`, { name, beta: 0.5, incubationDays: 4, infectiousDays: 8, mortalityRate: 0.02 });
      created.push(added.id);
      expect(added).toMatchObject({ name, beta: 0.5, infectiousDays: 8, preset: false });

      const playable = await playablePathogens(store);
      expect(playable.slice(0, PATHOGENS.length)).toEqual(PATHOGENS);
      expect(playable.find((p) => p.id === added.slug)).toMatchObject({ name: { mk: name, en: name }, r0: 4, incubationDays: 4, infectiousDays: 8, ifr: 0.02 });
      expect((await store.find(added.id))?.name).toBe(name);

      const changed = await store.update(added.id, { name, beta: 0.7, incubationDays: 6, infectiousDays: 3, mortalityRate: 0.1 });
      expect(changed).toMatchObject({ beta: 0.7, incubationDays: 6, infectiousDays: 3, mortalityRate: 0.1 });

      await store.delete(added.id);
      expect(await store.find(added.id)).toBeNull();
      expect((await store.list()).some((p) => p.id === added.id)).toBe(false);
    });
  });
}

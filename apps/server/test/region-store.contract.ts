import type { RegionStore } from '../src/admin/region.store.js';

/** Same tests for the PostgreSQL and the in-memory region store (admin page, FR-16). */
export function describeRegionStore(name: string, makeStore: () => RegionStore) {
  describe(`${name} region store`, () => {
    let store: RegionStore;
    let created: number[] = [];
    const unique = () => `Test town ${Math.random().toString(16).slice(2, 8)}`;

    beforeEach(() => {
      store = makeStore();
    });
    afterEach(async () => {
      for (const id of created) await store.delete(id);
      created = [];
    });

    it("lists the engine's cities with their slug", async () => {
      const skopje = (await store.list()).find((r) => r.slug === 'skopje');
      expect(skopje?.name).toBe('Skopje');
      expect(skopje?.population).toBeGreaterThan(400_000);
    });

    it('adds, changes and deletes a region of its own', async () => {
      const name = unique();
      const added = await store.create({ name, population: 5000, hospitalBeds: 6 });
      created.push(added.id);
      expect(added).toMatchObject({ name, slug: null, population: 5000 });

      const changed = await store.update(added.id, { name, population: 6000, hospitalBeds: 8 });
      expect(changed).toMatchObject({ population: 6000, hospitalBeds: 8 });

      await store.delete(added.id);
      expect(await store.find(added.id)).toBeNull();
    });
  });
}

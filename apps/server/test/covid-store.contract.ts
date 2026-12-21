import type { CovidDay, CovidStore } from '../src/covid/covid.store.js';

/** Same tests for the PostgreSQL and the in-memory COVID-19 store. Uses made-up country codes. */
export function describeCovidStore(name: string, makeStore: () => CovidStore, cleanup?: (countries: string[]) => Promise<void>) {
  describe(`${name} COVID-19 store`, () => {
    let store: CovidStore;
    const countries = ['ZZA', 'ZZB'];
    const day = (date: string, newCases: number, totalCases: number, deaths = 0): CovidDay => ({
      country: 'ZZA',
      date,
      newCases,
      totalCases,
      deaths,
    });

    beforeEach(async () => {
      store = makeStore();
      await cleanup?.(countries);
    });

    afterAll(async () => {
      await cleanup?.(countries);
    });

    it('stores days and lists them oldest first', async () => {
      await store.replace('ZZA', [day('2020-03-08', 3, 4, 1), day('2020-03-01', 1, 1)]);
      expect(await store.count('ZZA')).toBe(2);
      expect(await store.list('ZZA')).toEqual([day('2020-03-01', 1, 1), day('2020-03-08', 3, 4, 1)]);
    });

    it('replaces all days of one country and leaves the others alone', async () => {
      await store.replace('ZZA', [day('2020-03-01', 1, 1), day('2020-03-08', 3, 4)]);
      await store.replace('ZZB', [{ ...day('2020-03-01', 9, 9), country: 'ZZB' }]);
      await store.replace('ZZA', [day('2021-01-03', 5, 50)]);
      expect(await store.list('ZZA')).toEqual([day('2021-01-03', 5, 50)]);
      expect(await store.count('ZZB')).toBe(1);
    });

    it('has nothing for an unknown country and refuses two rows with the same date', async () => {
      expect(await store.count('ZZB')).toBe(0);
      expect(await store.list('ZZB')).toEqual([]);
      await expect(store.replace('ZZA', [day('2020-03-01', 1, 1), day('2020-03-01', 2, 3)])).rejects.toThrow();
    });
  });
}

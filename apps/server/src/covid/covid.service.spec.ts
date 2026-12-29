import { BadRequestException, NotFoundException } from '@nestjs/common';
import { InMemoryCovidStore } from './covid.store.js';
import { CovidService } from './covid.service.js';

describe('CovidService (real data for Macedonia) (FR-14, FR-15)', () => {
  let store: InMemoryCovidStore;
  let service: CovidService;

  beforeEach(async () => {
    store = new InMemoryCovidStore();
    service = new CovidService(store);
    await service.onApplicationBootstrap();
  });

  it('imports the bundled Our World in Data file on the first start', async () => {
    expect(await store.count('MKD')).toBe(1674);
    const series = await service.series('mkd');
    expect(series.country).toBe('MKD');
    expect(series.from).toBe('2020-03-01');
    expect(series.to).toBe('2024-08-04');
    // OWID's own running totals on the last day.
    expect(series.totalCases).toBe(350_924);
    expect(series.totalDeaths).toBe(9_978);
    expect(series.source.license).toBe('CC BY 4.0');
  });

  it('does not import again when the data is already there', async () => {
    await store.replace('MKD', [{ country: 'MKD', date: '2020-03-01', newCases: 1, totalCases: 1, deaths: 0 }]);
    const fresh = new CovidService(store);
    await fresh.onApplicationBootstrap();
    expect(await store.count('MKD')).toBe(1);
  });

  it('estimates β and R0 from the autumn 2020 wave', async () => {
    const estimate = await service.estimate('MKD', { from: '2020-09-27', to: '2020-11-08' });
    expect(estimate.points).toBe(7);
    expect(estimate.doublingDays).toBeGreaterThan(12);
    expect(estimate.doublingDays).toBeLessThan(16);
    expect(estimate.r0).toBeGreaterThan(1.4);
    expect(estimate.r0).toBeLessThan(2);
    expect(estimate.incubationDays).toBe(5);
    expect(estimate.infectiousDays).toBe(7);
    const longer = await service.estimate('MKD', { from: '2020-09-27', to: '2020-11-08', infectiousDays: '10' });
    expect(longer.r0).toBeGreaterThan(estimate.r0);
  });

  it('turns the growth of a later wave into R0 when part of the people were already immune', async () => {
    const delta = { from: '2021-07-18', to: '2021-08-15' };
    const naive = await service.estimate('MKD', delta);
    expect(naive.immuneShare).toBe(0);
    expect(naive.rt).toBeCloseTo(naive.r0, 9);
    const aware = await service.estimate('MKD', { ...delta, immune: '0.4' });
    expect(aware.immuneShare).toBe(0.4);
    expect(aware.rt).toBeCloseTo(naive.r0, 9);
    expect(aware.r0).toBeCloseTo(naive.r0 / 0.6, 9);
    await expect(service.estimate('MKD', { ...delta, immune: '0.99' })).rejects.toThrow(/immune/);
    await expect(service.estimate('MKD', { ...delta, immune: 'lots' })).rejects.toThrow(BadRequestException);
  });

  it('explains bad requests', async () => {
    await expect(service.estimate('MKD', { from: '2020-10-04' })).rejects.toThrow(BadRequestException);
    await expect(service.estimate('MKD', { from: '2020-11-08', to: '2020-09-27' })).rejects.toThrow(/before/);
    await expect(service.estimate('MKD', { from: '2020-10-04', to: '2020-10-11' })).rejects.toThrow(/at least 3 weeks/);
    await expect(service.estimate('MKD', { from: '2020-09-27', to: '2020-11-08', infectiousDays: '99' })).rejects.toThrow(
      /infectiousDays/,
    );
    await expect(service.series('XYZ')).rejects.toThrow(NotFoundException);
  });
});

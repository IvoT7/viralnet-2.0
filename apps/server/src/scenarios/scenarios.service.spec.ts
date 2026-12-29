import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InMemoryScenarioStore } from './scenario.store.js';
import { ScenariosService } from './scenarios.service.js';

const validBody = {
  name: 'COVID-19, early masks',
  config: {
    population: 100000,
    initialInfected: 10,
    days: 200,
    disease: { r0: 2.8, incubationDays: 5, infectiousDays: 7, ifr: 0.006 },
    interventions: [{ type: 'masks', startDay: 10, endDay: 150 }],
  },
};

describe('ScenariosService (FR-03–05, FR-07)', () => {
  let service: ScenariosService;

  beforeEach(() => {
    service = new ScenariosService(new InMemoryScenarioStore());
  });

  it('creates, lists and finds scenarios', async () => {
    const created = await service.create(validBody);
    expect(created.id).toBeTruthy();
    expect(await service.list()).toHaveLength(1);
    expect((await service.get(created.id)).name).toBe('COVID-19, early masks');
    expect((await service.get(created.shareCode)).id).toBe(created.id);
  });

  it('rejects invalid scenarios', async () => {
    await expect(service.create({ name: '', config: validBody.config })).rejects.toThrow(BadRequestException);
    await expect(service.create({ ...validBody, config: { ...validBody.config, population: 0 } })).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      service.create({ ...validBody, config: { ...validBody.config, interventions: [{ type: 'magic', startDay: 0, endDay: 1 }] } }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.create({ ...validBody, config: { ...validBody.config, initialImmune: 100_000 } }),
    ).rejects.toThrow(/initialImmune/);
    expect(await service.list()).toHaveLength(0);
  });

  it('keeps people who are already immune and runs with them', async () => {
    const created = await service.create({ ...validBody, config: { ...validBody.config, initialImmune: 60_000 } });
    expect((await service.get(created.id)).config.initialImmune).toBe(60_000);
    const fresh = await service.run((await service.create(validBody)).id, 10);
    const later = await service.run(created.id, 10);
    expect(later.summary.attackRate.median).toBeLessThan(fresh.summary.attackRate.median);
  });

  it('runs a scenario with the shared engine', async () => {
    const created = await service.create(validBody);
    const result = await service.run(created.id, 10);
    expect(result.runs).toBe(10);
    expect(result.summary.peakInfected.median).toBeGreaterThan(0);
  });

  it('accepts a known disease preset and rejects an unknown one', async () => {
    expect((await service.create({ ...validBody, pathogen: 'covid19' })).pathogen).toBe('covid19');
    expect((await service.create(validBody)).pathogen).toBeNull();
    await expect(service.create({ ...validBody, pathogen: 'zombie' })).rejects.toThrow(BadRequestException);
  });

  it('keeps a history of server runs', async () => {
    const created = await service.create(validBody);
    const first = await service.run(created.id, 5);
    const second = await service.run(created.shareCode, 6);
    expect((await service.runs(created.id)).map((r) => r.id)).toEqual([second.id, first.id]);
  });

  it('lets only the owner (or an admin) delete an owned scenario', async () => {
    const owned = await service.create(validBody, 'user-ana');
    expect((await service.mine('user-ana')).map((s) => s.id)).toEqual([owned.id]);
    await expect(service.remove(owned.id)).rejects.toThrow(ForbiddenException);
    await expect(service.remove(owned.id, { id: 'user-boris', email: 'b@x.mk', role: 'user' })).rejects.toThrow(
      ForbiddenException,
    );
    await service.remove(owned.id, { id: 'admin', email: 'a@x.mk', role: 'admin' });
    const again = await service.create(validBody, 'user-ana');
    await service.remove(again.id, { id: 'user-ana', email: 'ana@x.mk', role: 'user' });
    expect(await service.mine('user-ana')).toEqual([]);
  });

  it('deletes scenarios', async () => {
    const created = await service.create(validBody);
    await service.remove(created.id);
    await expect(service.get(created.id)).rejects.toThrow(NotFoundException);
  });
});

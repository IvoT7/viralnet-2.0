import { BadRequestException, NotFoundException } from '@nestjs/common';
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

describe('ScenariosService', () => {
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
    expect(await service.list()).toHaveLength(0);
  });

  it('runs a scenario with the shared engine', async () => {
    const created = await service.create(validBody);
    const result = await service.run(created.id, 10);
    expect(result.runs).toBe(10);
    expect(result.summary.peakInfected.median).toBeGreaterThan(0);
  });

  it('deletes scenarios', async () => {
    const created = await service.create(validBody);
    await service.remove(created.id);
    await expect(service.get(created.id)).rejects.toThrow(NotFoundException);
  });
});

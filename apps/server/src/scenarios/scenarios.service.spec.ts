import { BadRequestException, NotFoundException } from '@nestjs/common';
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
    service = new ScenariosService();
  });

  it('creates, lists and finds scenarios', () => {
    const created = service.create(validBody);
    expect(created.id).toBeTruthy();
    expect(service.list()).toHaveLength(1);
    expect(service.get(created.id).name).toBe('COVID-19, early masks');
    expect(service.get(created.shareCode).id).toBe(created.id);
  });

  it('rejects invalid scenarios', () => {
    expect(() => service.create({ name: '', config: validBody.config })).toThrow(BadRequestException);
    expect(() => service.create({ ...validBody, config: { ...validBody.config, population: 0 } })).toThrow(
      BadRequestException,
    );
    expect(() =>
      service.create({ ...validBody, config: { ...validBody.config, interventions: [{ type: 'magic', startDay: 0, endDay: 1 }] } }),
    ).toThrow(BadRequestException);
  });

  it('runs a scenario with the shared engine', () => {
    const created = service.create(validBody);
    const result = service.run(created.id, 10);
    expect(result.runs).toBe(10);
    expect(result.summary.peakInfected.median).toBeGreaterThan(0);
  });

  it('deletes scenarios', () => {
    const created = service.create(validBody);
    service.remove(created.id);
    expect(() => service.get(created.id)).toThrow(NotFoundException);
  });
});

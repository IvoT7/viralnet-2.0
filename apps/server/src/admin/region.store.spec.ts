import { CITIES } from '@viralnet/engine';
import { describeRegionStore } from '../../test/region-store.contract.js';
import { createPrismaClient } from '../database/prisma.js';
import { createRegionStore } from './region-store.provider.js';
import { InMemoryRegionStore } from './region.store.js';
import { parseRegion, RegionsAdminService } from './regions-admin.service.js';

describeRegionStore('In-memory', () => new InMemoryRegionStore());

describe('createRegionStore', () => {
  it('uses PostgreSQL when there is a database and memory otherwise', async () => {
    expect(createRegionStore(null).kind).toBe('memory');
    const prisma = createPrismaClient('postgresql://user:pass@localhost:5433/db');
    expect(createRegionStore(prisma).kind).toBe('postgres');
    await prisma.$disconnect();
  });
});

describe('RegionsAdminService (FR-16)', () => {
  const town = { name: 'Krushevo', population: 5300, hospitalBeds: 6 };

  it('adds, edits and deletes its own regions, but never the engine cities', async () => {
    const service = new RegionsAdminService(new InMemoryRegionStore());
    expect(await service.list()).toHaveLength(CITIES.length);
    const skopje = (await service.list()).find((r) => r.slug === 'skopje')!;
    await expect(service.update(skopje.id, town)).rejects.toThrow('can’t be changed');
    await expect(service.remove(skopje.id)).rejects.toThrow('can’t be changed');

    const added = await service.create(town);
    await expect(service.create({ ...town, name: 'KRUSHEVO' })).rejects.toThrow('already exists');
    await expect(service.create({ ...town, name: 'Skopje' })).rejects.toThrow('already exists');
    expect((await service.update(added.id, { ...town, hospitalBeds: 10 })).hospitalBeds).toBe(10);
    await service.remove(added.id);
    await expect(service.remove(added.id)).rejects.toThrow('no such region');
  });

  it('checks the numbers', () => {
    expect(() => parseRegion({ ...town, population: 50 })).toThrow('population');
    expect(() => parseRegion({ ...town, population: 5300.5 })).toThrow('population');
    expect(() => parseRegion({ ...town, hospitalBeds: -1 })).toThrow('hospitalBeds');
    expect(() => parseRegion({ ...town, name: '' })).toThrow('name');
  });
});

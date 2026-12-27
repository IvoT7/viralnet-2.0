import { PATHOGENS } from '@viralnet/engine';
import { describePathogenStore } from '../../test/pathogen-store.contract.js';
import { createPrismaClient } from '../database/prisma.js';
import { createPathogenStore } from './pathogen-store.provider.js';
import { InMemoryPathogenStore } from './pathogen.store.js';
import { PathogensAdminService, parsePathogen } from './pathogens-admin.service.js';

describePathogenStore('In-memory', () => new InMemoryPathogenStore());

describe('createPathogenStore', () => {
  it('uses PostgreSQL when there is a database and memory otherwise', async () => {
    expect(createPathogenStore(null).kind).toBe('memory');
    const prisma = createPrismaClient('postgresql://user:pass@localhost:5433/db');
    expect(createPathogenStore(prisma).kind).toBe('postgres');
    await prisma.$disconnect();
  });
});

describe('PathogensAdminService (FR-16)', () => {
  const disease = { name: 'Zombie flu', beta: 0.6, incubationDays: 3, infectiousDays: 5, mortalityRate: 0.05 };

  it('adds a disease with its own slug, and refuses a name that is taken', async () => {
    const service = new PathogensAdminService(new InMemoryPathogenStore());
    const added = await service.create(disease);
    expect(added.slug).toMatch(/^custom-/);
    expect(added.preset).toBe(false);
    await expect(service.create({ ...disease, name: 'zombie FLU' })).rejects.toThrow('already exists');
    await expect(service.create({ ...disease, name: 'COVID-19' })).rejects.toThrow('already exists');
    expect(await service.list()).toHaveLength(PATHOGENS.length + 1);
  });

  it('edits and deletes its own diseases, but never the presets', async () => {
    const service = new PathogensAdminService(new InMemoryPathogenStore());
    const preset = (await service.list()).find((p) => p.preset)!;
    await expect(service.update(preset.id, disease)).rejects.toThrow('presets');
    await expect(service.remove(preset.id)).rejects.toThrow('presets');
    await expect(service.remove(9999)).rejects.toThrow('no such disease');

    const added = await service.create(disease);
    expect((await service.update(added.id, { ...disease, beta: 1.2 })).beta).toBe(1.2);
    await service.remove(added.id);
    expect((await service.list()).some((p) => p.id === added.id)).toBe(false);
  });

  it('checks the numbers', () => {
    expect(parsePathogen({ ...disease, name: '  Zombie flu  ' }).name).toBe('Zombie flu');
    expect(() => parsePathogen({ ...disease, name: 'Z' })).toThrow('name');
    expect(() => parsePathogen({ ...disease, beta: 0 })).toThrow('beta');
    expect(() => parsePathogen({ ...disease, beta: '0.5' })).toThrow('beta');
    expect(() => parsePathogen({ ...disease, incubationDays: 100 })).toThrow('incubationDays');
    expect(() => parsePathogen({ ...disease, infectiousDays: 0 })).toThrow('infectiousDays');
    expect(() => parsePathogen({ ...disease, mortalityRate: 1.5 })).toThrow('mortalityRate');
  });
});

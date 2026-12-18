import { randomUUID } from 'node:crypto';
import { describeScenarioStore } from '../../test/scenario-store.contract.js';
import { createPrismaClient } from '../database/prisma.js';
import { createScenarioStore } from './scenario-store.provider.js';
import { InMemoryScenarioStore } from './scenario.store.js';

describeScenarioStore('In-memory', () => new InMemoryScenarioStore(), async () => randomUUID());

describe('createScenarioStore', () => {
  it('uses PostgreSQL when there is a database and memory otherwise', async () => {
    expect(createScenarioStore(null).kind).toBe('memory');
    // Prisma connects lazily, so nothing is opened here.
    const prisma = createPrismaClient('postgresql://user:pass@localhost:5433/db');
    expect(createScenarioStore(prisma).kind).toBe('postgres');
    await prisma.$disconnect();
  });
});

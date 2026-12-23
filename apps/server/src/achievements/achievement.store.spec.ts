import { randomUUID } from 'node:crypto';
import { describeAchievementStore } from '../../test/achievement-store.contract.js';
import { createPrismaClient } from '../database/prisma.js';
import { createAchievementStore } from './achievement-store.provider.js';
import { InMemoryAchievementStore } from './achievement.store.js';

describeAchievementStore('In-memory', () => new InMemoryAchievementStore(), async () => randomUUID());

describe('createAchievementStore', () => {
  it('uses PostgreSQL when there is a database and memory otherwise', async () => {
    expect(createAchievementStore(null).kind).toBe('memory');
    const prisma = createPrismaClient('postgresql://user:pass@localhost:5433/db');
    expect(createAchievementStore(prisma).kind).toBe('postgres');
    await prisma.$disconnect();
  });
});

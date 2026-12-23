import { randomUUID } from 'node:crypto';
import { describeLeaderboardStore } from '../../test/leaderboard-store.contract.js';
import { createPrismaClient } from '../database/prisma.js';
import { InMemoryUserStore } from '../users/user.store.js';
import { createLeaderboardStore } from './leaderboard-store.provider.js';
import { InMemoryLeaderboardStore } from './leaderboard.store.js';

const names = new Map<string, string>();

describeLeaderboardStore(
  'In-memory',
  () => new InMemoryLeaderboardStore(async (id) => names.get(id) ?? ''),
  async (displayName) => {
    const id = randomUUID();
    names.set(id, displayName);
    return id;
  },
);

describe('createLeaderboardStore', () => {
  it('uses PostgreSQL when there is a database and memory otherwise', async () => {
    expect(createLeaderboardStore(null, new InMemoryUserStore()).kind).toBe('memory');
    // Prisma connects lazily, so nothing is opened here.
    const prisma = createPrismaClient('postgresql://user:pass@localhost:5433/db');
    expect(createLeaderboardStore(prisma, new InMemoryUserStore()).kind).toBe('postgres');
    await prisma.$disconnect();
  });
});

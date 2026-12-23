import { randomUUID } from 'node:crypto';
import { describeAchievementStore } from '../../test/achievement-store.contract.js';
import { createPrismaClient } from '../database/prisma.js';
import { ACHIEVEMENT_IDS } from './achievements.js';
import { PrismaAchievementStore, syncAchievements } from './prisma-achievement.store.js';

// Runs against the real PostgreSQL from DATABASE_URL: npm run test:db -w @viralnet/server
const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is not set. Start the database (docker compose up -d) and copy .env.example to .env.');

const prisma = createPrismaClient(url);
const testUsers: string[] = [];
beforeAll(() => syncAchievements(prisma));
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: testUsers } } });
  await prisma.$disconnect();
});

describe('achievements table', () => {
  it('holds every achievement after the sync, and the sync can run twice', async () => {
    await syncAchievements(prisma);
    const names = (await prisma.achievement.findMany()).map((a) => a.name);
    for (const id of ACHIEVEMENT_IDS) expect(names).toContain(id);
  });
});

describeAchievementStore(
  'PostgreSQL',
  () => new PrismaAchievementStore(prisma),
  async () => {
    const user = await prisma.user.create({
      data: { email: `test-${randomUUID()}@viralnet.test`, displayName: 'Test', passwordHash: 'x' },
    });
    testUsers.push(user.id);
    return user.id;
  },
);

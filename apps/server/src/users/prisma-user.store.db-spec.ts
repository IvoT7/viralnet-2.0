import { describeUserStore } from '../../test/user-store.contract.js';
import { createPrismaClient } from '../database/prisma.js';
import { PrismaUserStore } from './prisma-user.store.js';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is not set. Start the database (docker compose up -d) and copy .env.example to .env.');

const prisma = createPrismaClient(url);
afterAll(() => prisma.$disconnect());

describeUserStore(
  'PostgreSQL',
  () => new PrismaUserStore(prisma),
  async (emails) => {
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
  },
);

it('deleting a user removes their scores and keeps their scenarios without an owner', async () => {
  const store = new PrismaUserStore(prisma);
  const shareCode = Math.random().toString(16).slice(2, 12);
  const user = await store.insert({ email: `delete-${shareCode}@viralnet.test`, displayName: 'Ana', passwordHash: 'h', role: 'user' });
  await prisma.scenario.create({ data: { userId: user.id, name: 'Shared', config: {}, shareCode } });
  await prisma.leaderboardEntry.create({
    data: {
      userId: user.id, difficulty: 'normal', pathogen: 'covid19', originCityId: 'skopje', seed: 1, moves: [],
      score: 1, grade: 'D', deaths: 1, livesSaved: 1, days: 180, endReason: 'time',
    },
  });
  await store.delete(user.id);
  expect(await prisma.leaderboardEntry.count({ where: { userId: user.id } })).toBe(0);
  expect((await prisma.scenario.findUnique({ where: { shareCode } }))?.userId).toBeNull();
  await prisma.scenario.delete({ where: { shareCode } });
});

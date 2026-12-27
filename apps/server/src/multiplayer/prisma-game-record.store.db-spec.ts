import { randomUUID } from 'node:crypto';
import { describeGameRecordStore } from '../../test/game-record-store.contract.js';
import { createPrismaClient } from '../database/prisma.js';
import { syncPathogens } from '../scenarios/prisma-scenario.store.js';
import { PrismaGameRecordStore } from './prisma-game-record.store.js';

// Runs against the real PostgreSQL from DATABASE_URL: npm run test:db -w @viralnet/server
const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is not set. Start the database (docker compose up -d) and copy .env.example to .env.');

const prisma = createPrismaClient(url);
const testUsers: string[] = [];
beforeAll(() => syncPathogens(prisma));
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: testUsers } } });
  await prisma.$disconnect();
});

describeGameRecordStore(
  'PostgreSQL',
  () => new PrismaGameRecordStore(prisma),
  async (displayName) => {
    const user = await prisma.user.create({
      data: { email: `test-${randomUUID()}@viralnet.test`, displayName, passwordHash: 'x' },
    });
    testUsers.push(user.id);
    return user.id;
  },
);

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

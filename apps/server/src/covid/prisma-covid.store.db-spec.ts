import { describeCovidStore } from '../../test/covid-store.contract.js';
import { createPrismaClient } from '../database/prisma.js';
import { PrismaCovidStore } from './prisma-covid.store.js';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is not set. Start the database (docker compose up -d) and copy .env.example to .env.');

const prisma = createPrismaClient(url);
afterAll(() => prisma.$disconnect());

describeCovidStore(
  'PostgreSQL',
  () => new PrismaCovidStore(prisma),
  async (countries) => {
    await prisma.covidDaily.deleteMany({ where: { country: { in: countries } } });
  },
);

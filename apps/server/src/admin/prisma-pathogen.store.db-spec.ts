import { describePathogenStore } from '../../test/pathogen-store.contract.js';
import { createPrismaClient } from '../database/prisma.js';
import { syncPathogens } from '../scenarios/prisma-scenario.store.js';
import { PrismaPathogenStore } from './prisma-pathogen.store.js';

// Runs against the real PostgreSQL from DATABASE_URL: npm run test:db -w @viralnet/server
const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is not set. Start the database (docker compose up -d) and copy .env.example to .env.');

const prisma = createPrismaClient(url);
beforeAll(() => syncPathogens(prisma));
afterAll(() => prisma.$disconnect());

describePathogenStore('PostgreSQL', () => new PrismaPathogenStore(prisma));

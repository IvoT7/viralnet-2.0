import { describeRegionStore } from '../../test/region-store.contract.js';
import { createPrismaClient } from '../database/prisma.js';
import { syncRegions } from '../regions/regions.js';
import { PrismaRegionStore } from './prisma-region.store.js';

// Runs against the real PostgreSQL from DATABASE_URL: npm run test:db -w @viralnet/server
const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is not set. Start the database (docker compose up -d) and copy .env.example to .env.');

const prisma = createPrismaClient(url);
beforeAll(() => syncRegions(prisma));
afterAll(() => prisma.$disconnect());

describeRegionStore('PostgreSQL', () => new PrismaRegionStore(prisma));

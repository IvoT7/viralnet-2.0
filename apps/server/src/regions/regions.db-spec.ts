import { CITIES } from '@viralnet/engine';
import { createPrismaClient } from '../database/prisma.js';
import { regionLinkRows, syncRegions } from './regions.js';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is not set. Start the database (docker compose up -d) and copy .env.example to .env.');

const prisma = createPrismaClient(url);
afterAll(() => prisma.$disconnect());

describe('PostgreSQL regions', () => {
  it('fills regions and links from the engine, and running it again changes nothing', async () => {
    await syncRegions(prisma);
    const second = await syncRegions(prisma);
    expect(second).toEqual({ regions: CITIES.length, links: regionLinkRows().length });

    const regions = await prisma.region.findMany({ where: { slug: { in: CITIES.map((c) => c.id) } } });
    expect(regions).toHaveLength(CITIES.length);
    const skopje = regions.find((r) => r.slug === 'skopje')!;
    expect(skopje.hospitalBeds).toBe(632);
    const links = await prisma.regionLink.count({ where: { fromRegionId: skopje.id } });
    expect(links).toBe(regionLinkRows().filter((l) => l.from === 'skopje').length);
  });
});

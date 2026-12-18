import { PATHOGENS } from '@viralnet/engine';
import { randomUUID } from 'node:crypto';
import { describeScenarioStore } from '../../test/scenario-store.contract.js';
import { createPrismaClient } from '../database/prisma.js';
import { PrismaScenarioStore, syncPathogens } from './prisma-scenario.store.js';
import { ScenariosService } from './scenarios.service.js';

// Runs against the real PostgreSQL from DATABASE_URL (docker-compose.yml locally, a service in CI):
//   npm run test:db -w @viralnet/server
const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is not set. Start the database (docker compose up -d) and copy .env.example to .env.');

const prisma = createPrismaClient(url);
beforeAll(() => syncPathogens(prisma));
afterAll(() => prisma.$disconnect());

describe('pathogens table', () => {
  it('holds every engine preset after the sync, and the sync can run twice', async () => {
    await syncPathogens(prisma);
    const rows = await prisma.pathogen.findMany();
    expect(rows.map((r) => r.slug).sort()).toEqual(PATHOGENS.map((p) => p.id).sort());
    const covid = rows.find((r) => r.slug === 'covid19')!;
    expect(covid.beta).toBeCloseTo(2.8 / 7);
  });
});

const testUsers: string[] = [];
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: testUsers } } });
});

describeScenarioStore(
  'PostgreSQL',
  () => new PrismaScenarioStore(prisma),
  async () => {
    const user = await prisma.user.create({
      data: { email: `test-${randomUUID()}@viralnet.test`, displayName: 'Test', passwordHash: 'x' },
    });
    testUsers.push(user.id);
    return user.id;
  },
);

describe('ScenariosService on PostgreSQL', () => {
  it('saves a scenario, finds it by share code and runs it with the engine', async () => {
    const service = new ScenariosService(new PrismaScenarioStore(prisma));
    const created = await service.create({
      name: 'DB e2e',
      pathogen: 'influenza',
      config: {
        population: 50000,
        initialInfected: 5,
        days: 100,
        disease: { r0: 2, incubationDays: 4, infectiousDays: 6, ifr: 0.01 },
        interventions: [{ type: 'lockdown', startDay: 20, endDay: 60 }],
      },
    });
    expect((await service.get(created.shareCode)).name).toBe('DB e2e');
    expect(created.pathogen).toBe('influenza');
    const result = await service.run(created.id, 5);
    expect(result.runs).toBe(5);
    expect((await service.runs(created.shareCode)).map((r) => r.id)).toEqual([result.id]);
    await service.remove(created.id);
    await expect(service.get(created.id)).rejects.toThrow('not found');
  });
});

import { describeScenarioStore } from '../../test/scenario-store.contract.js';
import { createPrismaClient } from '../database/prisma.js';
import { PrismaScenarioStore } from './prisma-scenario.store.js';
import { ScenariosService } from './scenarios.service.js';

// Runs against the real PostgreSQL from DATABASE_URL (docker-compose.yml locally, a service in CI):
//   npm run test:db -w @viralnet/server
const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is not set. Start the database (docker compose up -d) and copy .env.example to .env.');

const prisma = createPrismaClient(url);
afterAll(() => prisma.$disconnect());

describeScenarioStore('PostgreSQL', () => new PrismaScenarioStore(prisma));

describe('ScenariosService on PostgreSQL', () => {
  it('saves a scenario, finds it by share code and runs it with the engine', async () => {
    const service = new ScenariosService(new PrismaScenarioStore(prisma));
    const created = await service.create({
      name: 'DB e2e',
      config: {
        population: 50000,
        initialInfected: 5,
        days: 100,
        disease: { r0: 2, incubationDays: 4, infectiousDays: 6, ifr: 0.01 },
        interventions: [{ type: 'lockdown', startDay: 20, endDay: 60 }],
      },
    });
    expect((await service.get(created.shareCode)).name).toBe('DB e2e');
    const result = await service.run(created.id, 5);
    expect(result.runs).toBe(5);
    await service.remove(created.id);
    await expect(service.get(created.id)).rejects.toThrow('not found');
  });
});

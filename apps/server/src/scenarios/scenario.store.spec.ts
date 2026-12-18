import { describeScenarioStore } from '../../test/scenario-store.contract.js';
import { createScenarioStore } from './scenario-store.provider.js';
import { InMemoryScenarioStore } from './scenario.store.js';

describeScenarioStore('In-memory', () => new InMemoryScenarioStore());

describe('createScenarioStore', () => {
  it('uses PostgreSQL when DATABASE_URL is set and memory otherwise', async () => {
    expect(createScenarioStore('').kind).toBe('memory');
    const postgres = createScenarioStore('postgresql://user:pass@localhost:5433/db');
    expect(postgres.kind).toBe('postgres');
    // Prisma connects lazily, so nothing was opened; close it anyway.
    await (postgres as unknown as { onModuleDestroy(): Promise<void> }).onModuleDestroy();
  });
});

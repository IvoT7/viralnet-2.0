import type { Provider } from '@nestjs/common';
import { PRISMA } from '../database/database.module.js';
import type { PrismaClient } from '../database/prisma.js';
import { PrismaScenarioStore } from './prisma-scenario.store.js';
import { InMemoryScenarioStore, SCENARIO_STORE, type ScenarioStore } from './scenario.store.js';

/**
 * Picks the scenario store when the app starts:
 * a database (DATABASE_URL set) → PostgreSQL through Prisma; none → in memory, like Phase 0.
 */
export function createScenarioStore(prisma: PrismaClient | null): ScenarioStore {
  return prisma ? new PrismaScenarioStore(prisma) : new InMemoryScenarioStore();
}

export const scenarioStoreProvider: Provider = {
  provide: SCENARIO_STORE,
  inject: [PRISMA],
  useFactory: createScenarioStore,
};

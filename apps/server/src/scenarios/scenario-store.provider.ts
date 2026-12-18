import { Logger, type Provider } from '@nestjs/common';
import { createPrismaClient } from '../database/prisma.js';
import { PrismaScenarioStore } from './prisma-scenario.store.js';
import { InMemoryScenarioStore, SCENARIO_STORE, type ScenarioStore } from './scenario.store.js';

/**
 * Picks the scenario store when the app starts:
 * DATABASE_URL set   → PostgreSQL through Prisma (docker-compose.yml, or a hosted database),
 * DATABASE_URL empty → in memory, like Phase 0 (tests, CI, running without Docker).
 */
export function createScenarioStore(databaseUrl = process.env['DATABASE_URL']): ScenarioStore {
  if (databaseUrl) return new PrismaScenarioStore(createPrismaClient(databaseUrl));
  Logger.warn('DATABASE_URL is not set: scenarios are kept in memory and lost on restart.', 'ScenarioStore');
  return new InMemoryScenarioStore();
}

export const scenarioStoreProvider: Provider = {
  provide: SCENARIO_STORE,
  useFactory: () => createScenarioStore(),
};

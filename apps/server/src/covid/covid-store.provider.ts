import type { Provider } from '@nestjs/common';
import { PRISMA } from '../database/database.module.js';
import type { PrismaClient } from '../database/prisma.js';
import { COVID_STORE, type CovidStore, InMemoryCovidStore } from './covid.store.js';
import { PrismaCovidStore } from './prisma-covid.store.js';

export function createCovidStore(prisma: PrismaClient | null): CovidStore {
  return prisma ? new PrismaCovidStore(prisma) : new InMemoryCovidStore();
}

export const covidStoreProvider: Provider = {
  provide: COVID_STORE,
  inject: [PRISMA],
  useFactory: createCovidStore,
};

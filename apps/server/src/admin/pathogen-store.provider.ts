import type { Provider } from '@nestjs/common';
import { PRISMA } from '../database/database.module.js';
import type { PrismaClient } from '../database/prisma.js';
import { InMemoryPathogenStore, PATHOGEN_STORE, type PathogenStore } from './pathogen.store.js';
import { PrismaPathogenStore } from './prisma-pathogen.store.js';

export function createPathogenStore(prisma: PrismaClient | null): PathogenStore {
  return prisma ? new PrismaPathogenStore(prisma) : new InMemoryPathogenStore();
}

export const pathogenStoreProvider: Provider = { provide: PATHOGEN_STORE, inject: [PRISMA], useFactory: createPathogenStore };

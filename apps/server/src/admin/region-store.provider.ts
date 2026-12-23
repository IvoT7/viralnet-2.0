import type { Provider } from '@nestjs/common';
import { PRISMA } from '../database/database.module.js';
import type { PrismaClient } from '../database/prisma.js';
import { PrismaRegionStore } from './prisma-region.store.js';
import { InMemoryRegionStore, REGION_STORE, type RegionStore } from './region.store.js';

export function createRegionStore(prisma: PrismaClient | null): RegionStore {
  return prisma ? new PrismaRegionStore(prisma) : new InMemoryRegionStore();
}

export const regionStoreProvider: Provider = { provide: REGION_STORE, inject: [PRISMA], useFactory: createRegionStore };

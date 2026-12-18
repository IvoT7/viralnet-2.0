import type { Provider } from '@nestjs/common';
import { PRISMA } from '../database/database.module.js';
import type { PrismaClient } from '../database/prisma.js';
import { PrismaUserStore } from './prisma-user.store.js';
import { InMemoryUserStore, USER_STORE, type UserStore } from './user.store.js';

export function createUserStore(prisma: PrismaClient | null): UserStore {
  return prisma ? new PrismaUserStore(prisma) : new InMemoryUserStore();
}

export const userStoreProvider: Provider = { provide: USER_STORE, inject: [PRISMA], useFactory: createUserStore };

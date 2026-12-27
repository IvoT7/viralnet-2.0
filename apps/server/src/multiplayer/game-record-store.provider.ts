import type { Provider } from '@nestjs/common';
import { PRISMA } from '../database/database.module.js';
import type { PrismaClient } from '../database/prisma.js';
import { USER_STORE, type UserStore } from '../users/user.store.js';
import { GAME_RECORD_STORE, type GameRecordStore, InMemoryGameRecordStore } from './game-record.store.js';
import { PrismaGameRecordStore } from './prisma-game-record.store.js';

export function createGameRecordStore(prisma: PrismaClient | null, users: UserStore): GameRecordStore {
  if (prisma) return new PrismaGameRecordStore(prisma);
  return new InMemoryGameRecordStore(async (id) => (await users.findById(id))?.displayName ?? '');
}

export const gameRecordStoreProvider: Provider = {
  provide: GAME_RECORD_STORE,
  inject: [PRISMA, USER_STORE],
  useFactory: createGameRecordStore,
};

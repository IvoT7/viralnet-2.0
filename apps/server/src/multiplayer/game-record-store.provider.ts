import type { Provider } from '@nestjs/common';
import { PRISMA } from '../database/database.module.js';
import type { PrismaClient } from '../database/prisma.js';
import { GAME_RECORD_STORE, type GameRecordStore, InMemoryGameRecordStore } from './game-record.store.js';
import { PrismaGameRecordStore } from './prisma-game-record.store.js';

export function createGameRecordStore(prisma: PrismaClient | null): GameRecordStore {
  return prisma ? new PrismaGameRecordStore(prisma) : new InMemoryGameRecordStore();
}

export const gameRecordStoreProvider: Provider = { provide: GAME_RECORD_STORE, inject: [PRISMA], useFactory: createGameRecordStore };

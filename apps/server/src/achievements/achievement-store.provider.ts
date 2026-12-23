import type { Provider } from '@nestjs/common';
import { PRISMA } from '../database/database.module.js';
import type { PrismaClient } from '../database/prisma.js';
import { ACHIEVEMENT_STORE, type AchievementStore, InMemoryAchievementStore } from './achievement.store.js';
import { PrismaAchievementStore } from './prisma-achievement.store.js';

export function createAchievementStore(prisma: PrismaClient | null): AchievementStore {
  return prisma ? new PrismaAchievementStore(prisma) : new InMemoryAchievementStore();
}

export const achievementStoreProvider: Provider = {
  provide: ACHIEVEMENT_STORE,
  inject: [PRISMA],
  useFactory: createAchievementStore,
};

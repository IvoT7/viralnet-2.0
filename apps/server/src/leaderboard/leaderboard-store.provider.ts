import type { Provider } from '@nestjs/common';
import { PRISMA } from '../database/database.module.js';
import type { PrismaClient } from '../database/prisma.js';
import { USER_STORE, type UserStore } from '../users/user.store.js';
import { InMemoryLeaderboardStore, LEADERBOARD_STORE, type LeaderboardStore } from './leaderboard.store.js';
import { PrismaLeaderboardStore } from './prisma-leaderboard.store.js';

export function createLeaderboardStore(prisma: PrismaClient | null, users: UserStore): LeaderboardStore {
  if (prisma) return new PrismaLeaderboardStore(prisma);
  return new InMemoryLeaderboardStore(async (id) => (await users.findById(id))?.displayName ?? '');
}

export const leaderboardStoreProvider: Provider = {
  provide: LEADERBOARD_STORE,
  inject: [PRISMA, USER_STORE],
  useFactory: createLeaderboardStore,
};

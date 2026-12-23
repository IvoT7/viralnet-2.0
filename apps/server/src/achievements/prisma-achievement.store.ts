import type { OnModuleInit } from '@nestjs/common';
import type { PrismaClient } from '../database/prisma.js';
import type { AchievementStore, EarnedAchievement } from './achievement.store.js';
import { ACHIEVEMENT_IDS, type AchievementId } from './achievements.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** PostgreSQL achievements: names in `achievements`, earned ones in `user_achievements`. */
export class PrismaAchievementStore implements AchievementStore, OnModuleInit {
  readonly kind = 'postgres' as const;

  constructor(private readonly prisma: PrismaClient) {}

  /** Keeps the `achievements` table equal to the list in achievements.ts. Safe on every start. */
  async onModuleInit(): Promise<void> {
    await syncAchievements(this.prisma);
  }

  async earned(userId: string): Promise<EarnedAchievement[]> {
    if (!UUID.test(userId)) return [];
    const rows = await this.prisma.userAchievement.findMany({
      where: { userId },
      orderBy: { earnedAt: 'asc' },
      include: { achievement: { select: { name: true } } },
    });
    return rows.map((r) => ({ id: r.achievement.name as AchievementId, earnedAt: r.earnedAt.toISOString() }));
  }

  async award(userId: string, ids: readonly AchievementId[]): Promise<void> {
    if (ids.length === 0) return;
    const rows = await this.prisma.achievement.findMany({ where: { name: { in: [...ids] } } });
    await this.prisma.userAchievement.createMany({
      data: rows.map((a) => ({ userId, achievementId: a.id })),
      skipDuplicates: true,
    });
  }

  async countEarned(): Promise<number> {
    return this.prisma.userAchievement.count();
  }
}

export async function syncAchievements(prisma: PrismaClient): Promise<void> {
  for (const name of ACHIEVEMENT_IDS) {
    await prisma.achievement.upsert({ where: { name }, create: { name }, update: {} });
  }
}

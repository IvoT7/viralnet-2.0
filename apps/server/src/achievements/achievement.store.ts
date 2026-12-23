import type { AchievementId } from './achievements.js';

export interface EarnedAchievement {
  id: AchievementId;
  earnedAt: string;
}

/** Who earned which achievement and when: PostgreSQL (`user_achievements`) or memory. */
export interface AchievementStore {
  readonly kind: 'postgres' | 'memory';
  /** Oldest first. */
  earned(userId: string): Promise<EarnedAchievement[]>;
  /** Saves new achievements with the current date; ones the player already has are left alone. */
  award(userId: string, ids: readonly AchievementId[]): Promise<void>;
  /** How many achievements all players have earned together (admin activity overview). */
  countEarned(): Promise<number>;
}

export const ACHIEVEMENT_STORE = Symbol('ACHIEVEMENT_STORE');

export class InMemoryAchievementStore implements AchievementStore {
  readonly kind = 'memory' as const;
  private readonly byUser = new Map<string, EarnedAchievement[]>();

  async earned(userId: string): Promise<EarnedAchievement[]> {
    return [...(this.byUser.get(userId) ?? [])];
  }

  async award(userId: string, ids: readonly AchievementId[]): Promise<void> {
    const list = this.byUser.get(userId) ?? [];
    const now = new Date().toISOString();
    for (const id of ids) if (!list.some((e) => e.id === id)) list.push({ id, earnedAt: now });
    this.byUser.set(userId, list);
  }

  async countEarned(): Promise<number> {
    let count = 0;
    for (const list of this.byUser.values()) count += list.length;
    return count;
  }
}

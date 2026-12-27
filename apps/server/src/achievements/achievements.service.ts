import { Inject, Injectable } from '@nestjs/common';
import { LEADERBOARD_STORE, type LeaderboardStore } from '../leaderboard/leaderboard.store.js';
import { GAME_RECORD_STORE, type GameRecordStore } from '../multiplayer/game-record.store.js';
import { viewFor } from '../multiplayer/played-games.js';
import { SCENARIO_STORE, type ScenarioStore } from '../scenarios/scenario.store.js';
import { ACHIEVEMENT_STORE, type AchievementStore } from './achievement.store.js';
import { ACHIEVEMENT_IDS, type AchievementId, earnedIds } from './achievements.js';

export interface AchievementStatus {
  id: AchievementId;
  earned: boolean;
  /** When it was earned, or null. */
  earnedAt: string | null;
  /** Earned just now, by this request (the end screen shows these). */
  isNew: boolean;
}

/**
 * Works out a player's achievements from their games (solo and multiplayer) and saved scenarios,
 * saves the new ones and returns all of them in a fixed order. Nothing has to tell this service when something
 * happens: it checks whenever the player asks.
 */
@Injectable()
export class AchievementsService {
  constructor(
    @Inject(ACHIEVEMENT_STORE) private readonly store: AchievementStore,
    @Inject(LEADERBOARD_STORE) private readonly games: LeaderboardStore,
    @Inject(SCENARIO_STORE) private readonly scenarios: ScenarioStore,
    @Inject(GAME_RECORD_STORE) private readonly played: GameRecordStore,
  ) {}

  async mine(userId: string): Promise<AchievementStatus[]> {
    const [games, scenarios, played, before] = await Promise.all([
      this.games.listByUser(userId),
      this.scenarios.listByOwner(userId),
      this.played.listByUser(userId),
      this.store.earned(userId),
    ]);
    const had = new Set(before.map((e) => e.id));
    const multiplayer = played.flatMap((g) => viewFor(userId, g) ?? []);
    const fresh = earnedIds({ games, scenarios: scenarios.length, multiplayer }).filter((id) => !had.has(id));
    if (fresh.length) await this.store.award(userId, fresh);
    const after = fresh.length ? await this.store.earned(userId) : before;
    const dates = new Map(after.map((e) => [e.id, e.earnedAt]));
    return ACHIEVEMENT_IDS.map((id) => ({
      id,
      earned: dates.has(id),
      earnedAt: dates.get(id) ?? null,
      isNew: fresh.includes(id),
    }));
  }
}

import { Inject, Injectable } from '@nestjs/common';
import { ACHIEVEMENT_STORE, type AchievementStore } from '../achievements/achievement.store.js';
import { LEADERBOARD_STORE, type LeaderboardStore } from '../leaderboard/leaderboard.store.js';
import { GAME_RECORD_STORE, type GameRecordStore } from '../multiplayer/game-record.store.js';
import { SCENARIO_STORE, type ScenarioStore } from '../scenarios/scenario.store.js';
import { USER_STORE, type UserStore } from '../users/user.store.js';

export interface Count {
  total: number;
  /** Added in the last 7 days. */
  lastWeek: number;
}

export interface Activity {
  users: Count & { admins: number };
  scenarios: Count;
  runs: Count;
  games: Count;
  /** Finished Virus vs Ministry and audience games. */
  multiplayer: Count;
  achievements: { total: number };
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Activity overview for admins (FR-18): how many users, saved scenarios, server runs, games (solo
 * and multiplayer) and achievements there are, and how many were added this week. Built from the stores, so it works
 * with PostgreSQL and in memory alike.
 */
@Injectable()
export class ActivityService {
  constructor(
    @Inject(USER_STORE) private readonly users: UserStore,
    @Inject(SCENARIO_STORE) private readonly scenarios: ScenarioStore,
    @Inject(LEADERBOARD_STORE) private readonly games: LeaderboardStore,
    @Inject(ACHIEVEMENT_STORE) private readonly achievements: AchievementStore,
    @Inject(GAME_RECORD_STORE) private readonly multiplayer: GameRecordStore,
  ) {}

  async overview(now = new Date()): Promise<Activity> {
    const since = now.getTime() - WEEK_MS;
    const count = (dates: string[]): Count => ({
      total: dates.length,
      lastWeek: dates.filter((d) => Date.parse(d) >= since).length,
    });
    const [users, scenarios, games, achievements, multiplayer] = await Promise.all([
      this.users.list(),
      this.scenarios.list(),
      this.games.listAll(),
      this.achievements.countEarned(),
      this.multiplayer.finishedDates(),
    ]);
    const runs = (await Promise.all(scenarios.map((s) => this.scenarios.listRuns(s.id)))).flat();
    return {
      users: { ...count(users.map((u) => u.createdAt)), admins: users.filter((u) => u.role === 'admin').length },
      scenarios: count(scenarios.map((s) => s.createdAt)),
      runs: count(runs.map((r) => r.createdAt)),
      games: count(games.map((g) => g.createdAt)),
      multiplayer: count(multiplayer),
      achievements: { total: achievements },
    };
  }
}

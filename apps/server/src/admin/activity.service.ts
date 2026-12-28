import { Inject, Injectable } from '@nestjs/common';
import { dailyDate, dayBefore } from '@viralnet/engine';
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

/** What happened on one day (in Macedonian time). */
export interface ActivityDay {
  /** "2026-12-28" */
  date: string;
  users: number;
  games: number;
  multiplayer: number;
}

export interface Activity {
  users: Count & { admins: number };
  scenarios: Count;
  runs: Count;
  games: Count;
  /** Finished Virus vs Ministry and audience games. */
  multiplayer: Count;
  achievements: { total: number };
  /** The last 30 days, oldest first, also the days when nothing happened. */
  days: ActivityDay[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const CHART_DAYS = 30;

/** How many of the times fall on each day; only the ones the chart needs. */
function perDay(times: string[], now: Date): Map<string, number> {
  const since = now.getTime() - (CHART_DAYS + 1) * DAY_MS;
  const counts = new Map<string, number>();
  for (const time of times) {
    if (Date.parse(time) < since) continue;
    const date = dailyDate(new Date(time));
    counts.set(date, (counts.get(date) ?? 0) + 1);
  }
  return counts;
}

/**
 * Activity overview for admins (FR-18): how many users, saved scenarios, server runs, games (solo
 * and multiplayer) and achievements there are, how many were added this week, and what happened on each
 * of the last 30 days. Built from the stores, so it works with PostgreSQL and in memory alike.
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
    const perDate = {
      users: perDay(users.map((u) => u.createdAt), now),
      games: perDay(games.map((g) => g.createdAt), now),
      multiplayer: perDay(multiplayer, now),
    };
    const days: ActivityDay[] = [];
    for (let date = dailyDate(now); days.length < CHART_DAYS; date = dayBefore(date)) {
      days.unshift({
        date,
        users: perDate.users.get(date) ?? 0,
        games: perDate.games.get(date) ?? 0,
        multiplayer: perDate.multiplayer.get(date) ?? 0,
      });
    }
    return {
      users: { ...count(users.map((u) => u.createdAt)), admins: users.filter((u) => u.role === 'admin').length },
      scenarios: count(scenarios.map((s) => s.createdAt)),
      runs: count(runs.map((r) => r.createdAt)),
      games: count(games.map((g) => g.createdAt)),
      multiplayer: count(multiplayer),
      achievements: { total: achievements },
      days,
    };
  }
}

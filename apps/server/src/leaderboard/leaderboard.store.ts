import type { Difficulty, EndReason, GameMove, Grade } from '@viralnet/engine';
import { randomUUID } from 'node:crypto';

/** One finished Command Center game on the leaderboard (table `leaderboard_entries`). */
export interface LeaderboardEntry {
  id: string;
  userId: string;
  displayName: string;
  difficulty: Difficulty;
  pathogen: string;
  originCityId: string;
  seed: number;
  score: number;
  grade: Grade;
  deaths: number;
  livesSaved: number;
  days: number;
  endReason: EndReason;
  createdAt: string;
}

export type NewLeaderboardEntry = Omit<LeaderboardEntry, 'id' | 'displayName' | 'createdAt'> & {
  moves: GameMove[];
};

/** A saved game with its moves: enough to show the whole game again. */
export type GameReplay = LeaderboardEntry & { moves: GameMove[] };

/** One exact outbreak: everybody who plays it gets the same disease, city and random numbers. */
export type SameGame = Pick<LeaderboardEntry, 'pathogen' | 'originCityId' | 'seed'>;

/**
 * Where leaderboard games are kept: PostgreSQL through Prisma, or in memory
 * (tests, running without Docker). Same idea as ScenarioStore.
 */
export interface LeaderboardStore {
  readonly kind: 'postgres' | 'memory';
  insert(entry: NewLeaderboardEntry): Promise<LeaderboardEntry>;
  /**
   * Each player's best game for one difficulty, best first: higher score, then fewer
   * deaths, then the earlier game. With `game`, only games of that exact outbreak (daily challenge).
   */
  top(difficulty: Difficulty, limit: number, game?: SameGame): Promise<LeaderboardEntry[]>;
  /** One game with its moves, or null when it doesn't exist. */
  find(id: string): Promise<GameReplay | null>;
  /** Every game of one player, newest first (profile history, achievements). */
  listByUser(userId: string): Promise<LeaderboardEntry[]>;
  /** Every game of every player, newest first (admin activity overview). */
  listAll(): Promise<LeaderboardEntry[]>;
  delete(id: string): Promise<void>;
}

export const LEADERBOARD_STORE = Symbol('LEADERBOARD_STORE');

/** Sort order of the leaderboard, shared by both stores. */
export function compareEntries(a: LeaderboardEntry, b: LeaderboardEntry): number {
  return b.score - a.score || a.deaths - b.deaths || a.createdAt.localeCompare(b.createdAt);
}

/** Keeps the first (best) entry of every player; the list must already be sorted. */
export function bestPerPlayer(sorted: LeaderboardEntry[], limit: number): LeaderboardEntry[] {
  const seen = new Set<string>();
  const result: LeaderboardEntry[] = [];
  for (const entry of sorted) {
    if (seen.has(entry.userId)) continue;
    seen.add(entry.userId);
    result.push(entry);
    if (result.length === limit) break;
  }
  return result;
}

export class InMemoryLeaderboardStore implements LeaderboardStore {
  readonly kind = 'memory' as const;
  private readonly entries: LeaderboardEntry[] = [];
  private readonly moves = new Map<string, GameMove[]>();

  /** In memory there is no users table, so the display name comes from the caller. */
  constructor(private readonly displayName: (userId: string) => Promise<string>) {}

  async insert(entry: NewLeaderboardEntry): Promise<LeaderboardEntry> {
    const { moves, ...rest } = entry;
    const stored: LeaderboardEntry = {
      id: randomUUID(),
      ...rest,
      displayName: await this.displayName(entry.userId),
      createdAt: new Date().toISOString(),
    };
    this.entries.push(stored);
    this.moves.set(stored.id, moves);
    return stored;
  }

  async top(difficulty: Difficulty, limit: number, game?: SameGame): Promise<LeaderboardEntry[]> {
    const same = (e: LeaderboardEntry) =>
      !game || (e.pathogen === game.pathogen && e.originCityId === game.originCityId && e.seed === game.seed);
    const sorted = this.entries.filter((e) => e.difficulty === difficulty && same(e)).sort(compareEntries);
    return bestPerPlayer(sorted, limit);
  }

  async find(id: string): Promise<GameReplay | null> {
    const entry = this.entries.find((e) => e.id === id);
    return entry ? { ...entry, moves: this.moves.get(id) ?? [] } : null;
  }

  async listByUser(userId: string): Promise<LeaderboardEntry[]> {
    return this.entries.filter((e) => e.userId === userId).reverse();
  }

  async listAll(): Promise<LeaderboardEntry[]> {
    return [...this.entries].reverse();
  }

  async delete(id: string): Promise<void> {
    const index = this.entries.findIndex((e) => e.id === id);
    if (index >= 0) this.entries.splice(index, 1);
    this.moves.delete(id);
  }
}

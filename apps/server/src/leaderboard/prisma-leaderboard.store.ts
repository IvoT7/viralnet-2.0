import type { Difficulty, EndReason, GameMove, Grade } from '@viralnet/engine';
import type { PrismaClient } from '../database/prisma.js';
import type { LeaderboardEntry as Row, Prisma } from '../generated/prisma/client.js';
import {
  bestPerPlayer,
  type GameReplay,
  type LeaderboardEntry,
  type LeaderboardStore,
  type NewLeaderboardEntry,
  type SameGame,
} from './leaderboard.store.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WITH_NAME = { user: { select: { displayName: true } } } as const;

/** PostgreSQL leaderboard (table `leaderboard_entries`). */
export class PrismaLeaderboardStore implements LeaderboardStore {
  readonly kind = 'postgres' as const;

  constructor(private readonly prisma: PrismaClient) {}

  async insert(entry: NewLeaderboardEntry): Promise<LeaderboardEntry> {
    const row = await this.prisma.leaderboardEntry.create({
      data: { ...entry, moves: entry.moves as unknown as Prisma.InputJsonValue },
      include: WITH_NAME,
    });
    return toEntry(row);
  }

  async top(difficulty: Difficulty, limit: number, game?: SameGame): Promise<LeaderboardEntry[]> {
    // Sorted best first, so the first row of each player is that player's best game.
    const rows = await this.prisma.leaderboardEntry.findMany({
      where: { difficulty, ...(game && { pathogen: game.pathogen, originCityId: game.originCityId, seed: game.seed }) },
      orderBy: [{ score: 'desc' }, { deaths: 'asc' }, { createdAt: 'asc' }],
      omit: { moves: true },
      include: WITH_NAME,
    });
    return bestPerPlayer(rows.map(toEntry), limit);
  }

  async find(id: string): Promise<GameReplay | null> {
    if (!UUID.test(id)) return null;
    const row = await this.prisma.leaderboardEntry.findUnique({ where: { id }, include: WITH_NAME });
    return row && { ...toEntry(row), moves: row.moves as unknown as GameMove[] };
  }

  async listByUser(userId: string): Promise<LeaderboardEntry[]> {
    if (!UUID.test(userId)) return [];
    const rows = await this.prisma.leaderboardEntry.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      omit: { moves: true },
      include: WITH_NAME,
    });
    return rows.map(toEntry);
  }

  async listAll(): Promise<LeaderboardEntry[]> {
    const rows = await this.prisma.leaderboardEntry.findMany({
      orderBy: { createdAt: 'desc' },
      omit: { moves: true },
      include: WITH_NAME,
    });
    return rows.map(toEntry);
  }

  async delete(id: string): Promise<void> {
    if (UUID.test(id)) await this.prisma.leaderboardEntry.deleteMany({ where: { id } });
  }
}

function toEntry(row: Omit<Row, 'moves'> & { user: { displayName: string } }): LeaderboardEntry {
  return {
    id: row.id,
    userId: row.userId,
    displayName: row.user.displayName,
    difficulty: row.difficulty as Difficulty,
    pathogen: row.pathogen,
    originCityId: row.originCityId,
    seed: row.seed,
    score: row.score,
    grade: row.grade as Grade,
    deaths: row.deaths,
    livesSaved: row.livesSaved,
    days: row.days,
    endReason: row.endReason as EndReason,
    createdAt: row.createdAt.toISOString(),
  };
}

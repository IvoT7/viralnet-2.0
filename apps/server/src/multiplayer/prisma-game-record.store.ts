import type { PrismaClient } from '../database/prisma.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { GameMode, GameRecord, GameRecordStore } from './game-record.store.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** PostgreSQL game records: `game_sessions`, `game_players`, `game_events` (spec §7). */
export class PrismaGameRecordStore implements GameRecordStore {
  readonly kind = 'postgres' as const;

  constructor(private readonly prisma: PrismaClient) {}

  async start(pathogen: string, players: { userId: string; side: 'ministry' | 'virus' }[], mode: GameMode = 'versus'): Promise<string> {
    const row = await this.prisma.gameSession.create({
      data: {
        mode,
        status: 'running',
        // Linked to the pathogens row (foreign key), filled from the engine presets on start.
        pathogen: { connect: { slug: pathogen } },
        players: { create: players.map((p) => ({ userId: p.userId, side: p.side })) },
      },
    });
    return row.id;
  }

  async addEvent(sessionId: string, day: number, action: unknown): Promise<void> {
    await this.prisma.gameEvent.create({ data: { sessionId, day, action: action as Prisma.InputJsonValue } });
  }

  async finish(sessionId: string, scores: { userId: string; score: number }[]): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.gameSession.update({ where: { id: sessionId }, data: { status: 'finished' } }),
      ...scores.map((s) =>
        this.prisma.gamePlayer.update({ where: { sessionId_userId: { sessionId, userId: s.userId } }, data: { score: s.score } }),
      ),
    ]);
  }

  async find(sessionId: string): Promise<GameRecord | null> {
    if (!UUID.test(sessionId)) return null;
    const row = await this.prisma.gameSession.findUnique({
      where: { id: sessionId },
      include: {
        pathogen: { select: { slug: true } },
        players: true,
        events: { orderBy: [{ day: 'asc' }, { createdAt: 'asc' }] },
      },
    });
    if (!row) return null;
    return {
      id: row.id,
      mode: row.mode,
      status: row.status as GameRecord['status'],
      pathogen: row.pathogen?.slug ?? null,
      players: row.players.map((p) => ({ userId: p.userId, side: p.side as 'ministry' | 'virus', score: p.score })),
      events: row.events.map((e) => ({ day: e.day, action: e.action })),
      createdAt: row.createdAt.toISOString(),
    };
  }

  async delete(sessionId: string): Promise<void> {
    if (UUID.test(sessionId)) await this.prisma.gameSession.deleteMany({ where: { id: sessionId } });
  }
}

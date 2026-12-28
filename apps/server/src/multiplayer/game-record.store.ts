import { randomUUID } from 'node:crypto';

export type GameMode = 'versus' | 'computer' | 'audience';

/**
 * A finished or running multiplayer game as it is kept in the database: `game_sessions` (its mode),
 * `game_players` (side and score) and `game_events` (one row per move, or per vote count).
 * An audience game has one player, its host: the mayors play without an account. A game against the
 * computer has one player too.
 */
export interface GameRecord {
  id: string;
  mode: string;
  status: 'running' | 'finished';
  pathogen: string | null;
  players: { userId: string; side: 'ministry' | 'virus'; score: number }[];
  events: { day: number; action: unknown }[];
  createdAt: string;
}

/** A finished game for the profile: the players with their names, without the moves. */
export interface PlayedGame {
  id: string;
  mode: GameMode;
  pathogen: string | null;
  createdAt: string;
  players: { userId: string; displayName: string; side: 'ministry' | 'virus'; score: number }[];
  /** Audience mode: the most people who voted in one count. 0 in other games. */
  voters: number;
}

/** The most voters in the vote counts of an audience game (`{ type: 'count', voters }`). */
export function mostVoters(actions: unknown[]): number {
  return Math.max(0, ...actions.map((a) => Number((a as { voters?: unknown } | null)?.voters ?? 0)));
}

export interface GameRecordStore {
  readonly kind: 'postgres' | 'memory';
  /** Saves a new running game with its players; returns its id. */
  start(pathogen: string, players: { userId: string; side: 'ministry' | 'virus' }[], mode?: GameMode): Promise<string>;
  addEvent(sessionId: string, day: number, action: unknown): Promise<void>;
  finish(sessionId: string, scores: { userId: string; score: number }[]): Promise<void>;
  find(sessionId: string): Promise<GameRecord | null>;
  /** The finished games of one player, newest first (profile, achievements). */
  listByUser(userId: string): Promise<PlayedGame[]>;
  /** When each finished game started (admin activity overview). */
  finishedDates(): Promise<string[]>;
  delete(sessionId: string): Promise<void>;
}

export const GAME_RECORD_STORE = Symbol('GAME_RECORD_STORE');

export class InMemoryGameRecordStore implements GameRecordStore {
  readonly kind = 'memory' as const;
  private readonly records = new Map<string, GameRecord>();

  /** In memory there is no users table, so the display name comes from the caller. */
  constructor(private readonly displayName: (userId: string) => Promise<string> = async () => '') {}

  async start(pathogen: string, players: { userId: string; side: 'ministry' | 'virus' }[], mode: GameMode = 'versus'): Promise<string> {
    const id = randomUUID();
    this.records.set(id, {
      id,
      mode,
      status: 'running',
      pathogen,
      players: players.map((p) => ({ ...p, score: 0 })),
      events: [],
      createdAt: new Date().toISOString(),
    });
    return id;
  }

  async addEvent(sessionId: string, day: number, action: unknown): Promise<void> {
    this.records.get(sessionId)?.events.push({ day, action });
  }

  async finish(sessionId: string, scores: { userId: string; score: number }[]): Promise<void> {
    const record = this.records.get(sessionId);
    if (!record) return;
    record.status = 'finished';
    for (const s of scores) {
      const player = record.players.find((p) => p.userId === s.userId);
      if (player) player.score = s.score;
    }
  }

  async find(sessionId: string): Promise<GameRecord | null> {
    const record = this.records.get(sessionId);
    return record ? structuredClone(record) : null;
  }

  async listByUser(userId: string): Promise<PlayedGame[]> {
    const games = this.finished().filter((r) => r.players.some((p) => p.userId === userId));
    return Promise.all(
      games.reverse().map(async (r) => ({
        id: r.id,
        mode: r.mode as GameMode,
        pathogen: r.pathogen,
        createdAt: r.createdAt,
        players: await Promise.all(r.players.map(async (p) => ({ ...p, displayName: await this.displayName(p.userId) }))),
        voters: mostVoters(r.events.map((e) => e.action)),
      })),
    );
  }

  async finishedDates(): Promise<string[]> {
    return this.finished().map((r) => r.createdAt);
  }

  private finished(): GameRecord[] {
    return [...this.records.values()].filter((r) => r.status === 'finished');
  }

  async delete(sessionId: string): Promise<void> {
    this.records.delete(sessionId);
  }
}

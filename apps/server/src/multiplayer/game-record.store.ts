import { randomUUID } from 'node:crypto';

export type GameMode = 'versus' | 'audience';

/**
 * A finished or running multiplayer game as it is kept in the database: `game_sessions` (its mode),
 * `game_players` (side and score) and `game_events` (one row per move, or per vote count).
 * An audience game has one player, its host: the mayors play without an account.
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

export interface GameRecordStore {
  readonly kind: 'postgres' | 'memory';
  /** Saves a new running game with its players; returns its id. */
  start(pathogen: string, players: { userId: string; side: 'ministry' | 'virus' }[], mode?: GameMode): Promise<string>;
  addEvent(sessionId: string, day: number, action: unknown): Promise<void>;
  finish(sessionId: string, scores: { userId: string; score: number }[]): Promise<void>;
  find(sessionId: string): Promise<GameRecord | null>;
  delete(sessionId: string): Promise<void>;
}

export const GAME_RECORD_STORE = Symbol('GAME_RECORD_STORE');

export class InMemoryGameRecordStore implements GameRecordStore {
  readonly kind = 'memory' as const;
  private readonly records = new Map<string, GameRecord>();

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

  async delete(sessionId: string): Promise<void> {
    this.records.delete(sessionId);
  }
}

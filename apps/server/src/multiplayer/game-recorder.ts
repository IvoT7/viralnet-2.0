import type { Logger } from '@nestjs/common';
import type { GameRecordStore } from './game-record.store.js';

type Write = (sessionId: string) => Promise<void>;

/**
 * Saves one running game. The writes wait for each other: a move made before the database has answered
 * for the first time (Neon's free one sleeps) is saved too, and in the right order. The game itself
 * never waits, and goes on without saving when the database doesn't answer.
 */
export class GameRecorder {
  private sessionId: string | null = null;
  private last: Promise<void>;

  constructor(
    private readonly store: GameRecordStore,
    private readonly logger: Logger,
    ...game: Parameters<GameRecordStore['start']>
  ) {
    this.last = store
      .start(...game)
      .then((id) => void (this.sessionId = id))
      .catch((error) => this.logger.error(`Could not save the game: ${String(error)}`));
  }

  addEvent(day: number, action: unknown): void {
    this.write((id) => this.store.addEvent(id, day, action));
  }

  finish(scores: { userId: string; score: number }[]): void {
    this.write((id) => this.store.finish(id, scores));
  }

  delete(): void {
    this.write((id) => this.store.delete(id));
  }

  private write(run: Write): void {
    this.last = this.last
      .then(() => (this.sessionId ? run(this.sessionId) : undefined))
      // One lost move is not a reason to lose the rest.
      .catch((error) => this.logger.warn(`Could not save a part of the game: ${String(error)}`));
  }
}

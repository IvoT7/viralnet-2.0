import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Difficulty, EndReason, GameMove, Grade } from '@viralnet/engine';
import type { Observable } from 'rxjs';
import { API_URL } from '../../core/api/api-url';

/** A finished game as the browser sends it: the setup and the moves, never a score. */
export interface GameSubmission {
  pathogenId: string;
  originCityId: string;
  difficulty: Difficulty;
  seed: number;
  moves: GameMove[];
}

/** One row of the leaderboard (see apps/server/src/leaderboard). */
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

/** A saved game with its moves, to watch it. */
export interface GameReplay extends LeaderboardEntry {
  moves: GameMove[];
}

export interface SubmitResult {
  entry: LeaderboardEntry;
  /** Place of the player's best game (1 = first). */
  rank: number;
  /** True when this game is now the player's best on that difficulty. */
  best: boolean;
  /** Set when the game was a daily challenge: which day, and your place on that day. */
  daily: { date: string; rank: number } | null;
}

/** HTTP calls for /api/leaderboard (FR-10). */
@Injectable({ providedIn: 'root' })
export class LeaderboardApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_URL);

  /** False when no API is configured: the leaderboard is hidden then. */
  readonly enabled = this.baseUrl !== '';

  /** The server replays the game and answers with its own score (needs a login). */
  submit(game: GameSubmission): Observable<SubmitResult> {
    return this.http.post<SubmitResult>(`${this.baseUrl}/leaderboard`, game);
  }

  /** URL of the list for one day's challenge ("2026-12-27"). */
  dailyUrl(date: string): string {
    return `${this.baseUrl}/leaderboard/daily?date=${date}`;
  }

  /** URL of one game with its moves. */
  replayUrl(id: string): string {
    return `${this.baseUrl}/leaderboard/${encodeURIComponent(id)}`;
  }

  /** URL of the list, for httpResource on the leaderboard page. */
  url(difficulty: Difficulty, limit = 20): string {
    return `${this.baseUrl}/leaderboard?difficulty=${difficulty}&limit=${limit}`;
  }
}

import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { API_URL } from '../../core/api/api-url';

/** The ids from apps/server/src/achievements/achievements.ts. Texts: `ach.<id>.title` / `.desc`. */
export type AchievementId =
  | 'first_game'
  | 'contained'
  | 'grade_s'
  | 'hard_a'
  | 'lives_1000'
  | 'all_diseases'
  | 'first_scenario'
  | 'five_scenarios'
  | 'versus_win'
  | 'full_room';

export interface AchievementStatus {
  id: AchievementId;
  earned: boolean;
  earnedAt: string | null;
  /** Earned by this very request. */
  isNew: boolean;
}

export const ACHIEVEMENT_ICONS: Record<AchievementId, string> = {
  first_game: '🎮',
  contained: '🛡️',
  grade_s: '🏆',
  hard_a: '💪',
  lives_1000: '❤️',
  all_diseases: '🦠',
  first_scenario: '🧪',
  five_scenarios: '📚',
  versus_win: '⚔️',
  full_room: '📱',
};

/** GET /api/achievements/mine: works out, saves and returns your achievements (FR-02). */
@Injectable({ providedIn: 'root' })
export class AchievementsApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_URL);

  readonly url = `${this.baseUrl}/achievements/mine`;

  mine(): Observable<AchievementStatus[]> {
    return this.http.get<AchievementStatus[]>(this.url);
  }
}

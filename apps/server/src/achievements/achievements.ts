import { PATHOGENS } from '@viralnet/engine';
import type { LeaderboardEntry } from '../leaderboard/leaderboard.store.js';
import type { PlayedGameView } from '../multiplayer/played-games.js';

/** What the rules look at: the player's submitted games, saved scenarios and multiplayer games. */
export interface PlayerStats {
  games: Pick<LeaderboardEntry, 'difficulty' | 'pathogen' | 'grade' | 'livesSaved' | 'endReason'>[];
  scenarios: number;
  multiplayer: Pick<PlayedGameView, 'mode' | 'won' | 'voters'>[];
}

/** How many people have to vote in an audience game for "full_room". */
export const FULL_ROOM = 10;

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

/**
 * Achievements on the profile (FR-02). The rules live here; the names are kept in the
 * `achievements` table and what each player earned (with the date) in `user_achievements`.
 * Texts are in the web app's dictionary (`ach.<id>`).
 */
export const ACHIEVEMENTS: readonly { id: AchievementId; earned: (s: PlayerStats) => boolean }[] = [
  { id: 'first_game', earned: (s) => s.games.length > 0 },
  { id: 'contained', earned: (s) => s.games.some((g) => g.endReason === 'contained') },
  { id: 'grade_s', earned: (s) => s.games.some((g) => g.grade === 'S') },
  { id: 'hard_a', earned: (s) => s.games.some((g) => g.difficulty === 'hard' && (g.grade === 'S' || g.grade === 'A')) },
  { id: 'lives_1000', earned: (s) => s.games.some((g) => g.livesSaved >= 1000) },
  { id: 'all_diseases', earned: (s) => PATHOGENS.every((p) => s.games.some((g) => g.pathogen === p.id)) },
  { id: 'first_scenario', earned: (s) => s.scenarios >= 1 },
  { id: 'five_scenarios', earned: (s) => s.scenarios >= 5 },
  { id: 'versus_win', earned: (s) => s.multiplayer.some((g) => g.mode === 'versus' && g.won === true) },
  { id: 'full_room', earned: (s) => s.multiplayer.some((g) => (g.voters ?? 0) >= FULL_ROOM) },
];

export const ACHIEVEMENT_IDS: readonly AchievementId[] = ACHIEVEMENTS.map((a) => a.id);

export function earnedIds(stats: PlayerStats): AchievementId[] {
  return ACHIEVEMENTS.filter((a) => a.earned(stats)).map((a) => a.id);
}

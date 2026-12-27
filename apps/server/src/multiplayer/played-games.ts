import type { GameMode, PlayedGame } from './game-record.store.js';

/** One finished multiplayer game as its player sees it on the profile. */
export interface PlayedGameView {
  id: string;
  mode: GameMode;
  pathogen: string | null;
  createdAt: string;
  side: 'ministry' | 'virus';
  score: number;
  /** Virus vs Ministry: did you win? null in audience mode, where the whole room plays together. */
  won: boolean | null;
  /** Virus vs Ministry: the other player's name, or null when that account is gone. */
  opponent: string | null;
  /** Audience mode: the most people who voted in one count. */
  voters: number | null;
}

export function viewFor(userId: string, game: PlayedGame): PlayedGameView | null {
  const me = game.players.find((p) => p.userId === userId);
  if (!me) return null;
  const versus = game.mode === 'versus';
  // The two scores always add up to 1000 and a tie goes to the Ministry (scoreVersus in the engine),
  // so your own score is enough, also when the other account was deleted.
  const won = me.side === 'ministry' ? me.score >= 500 : me.score > 500;
  return {
    id: game.id,
    mode: game.mode,
    pathogen: game.pathogen,
    createdAt: game.createdAt,
    side: me.side,
    score: me.score,
    won: versus ? won : null,
    opponent: versus ? (game.players.find((p) => p.userId !== userId)?.displayName ?? null) : null,
    voters: versus ? null : game.voters,
  };
}

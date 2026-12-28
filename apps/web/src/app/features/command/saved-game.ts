import type { GameMove, Pathogen } from '@viralnet/engine';
import type { GameSetup } from './game.service';

const KEY = 'viralnet.game';

/** A game in this browser. Playing the moves again up to `day` gives exactly the same game. */
export interface SavedGame {
  setup: GameSetup;
  seed: number;
  moves: GameMove[];
  day: number;
  /** The whole disease, because an admin can change or delete one while the game is waiting. */
  disease: Pathogen;
}

/** The saved game, or null when there is none or the saved text is broken. */
export function readSavedGame(): SavedGame | null {
  try {
    const game = JSON.parse(localStorage.getItem(KEY) ?? 'null') as SavedGame | null;
    const ok =
      game !== null &&
      typeof game.setup?.originCityId === 'string' &&
      typeof game.setup.difficulty === 'string' &&
      Number.isInteger(game.seed) &&
      Number.isInteger(game.day) &&
      Array.isArray(game.moves) &&
      typeof game.disease?.r0 === 'number' &&
      typeof game.disease.name?.mk === 'string';
    return ok ? game : null;
  } catch {
    return null;
  }
}

/** Saves the game, or removes it with null. A browser that blocks storage only loses this extra. */
export function writeSavedGame(game: SavedGame | null): void {
  try {
    if (game) localStorage.setItem(KEY, JSON.stringify(game));
    else localStorage.removeItem(KEY);
  } catch {
    // Nothing to do: the game itself goes on.
  }
}

import { CITIES } from './cities.js';
import type { Difficulty } from './game.js';
import { PATHOGENS } from './pathogens.js';
import { createRng } from './rng.js';

/**
 * Daily challenge: one Command Center game a day that is the same for everybody, so the scores can
 * be compared fairly. Everything follows from the date, so the browser and the server work it out
 * on their own and always agree.
 */
export interface DailyChallenge {
  /** "2026-12-27" */
  date: string;
  pathogenId: string;
  originCityId: string;
  difficulty: Difficulty;
  seed: number;
}

/** Without the flu: its outbreak sometimes dies out by itself, and then everybody gets 1000 points. */
const DAILY_PATHOGENS = PATHOGENS.filter((p) => p.id !== 'influenza');

/** The date in Macedonia, where a new challenge starts at midnight. */
export function dailyDate(now: Date): string {
  // Swedish dates are written YYYY-MM-DD.
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Skopje' }).format(now);
}

export function dayBefore(date: string): string {
  return new Date(Date.parse(date) - 86_400_000).toISOString().slice(0, 10);
}

/** True for a real date written as YYYY-MM-DD. */
export function isDailyDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  // "2026-02-30" is either refused or moved to March, depending on the browser.
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}

export function dailyChallenge(date: string): DailyChallenge {
  const rng = createRng(Number(date.replaceAll('-', '')));
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)];
  return {
    date,
    pathogenId: pick(DAILY_PATHOGENS).id,
    originCityId: pick(CITIES).id,
    difficulty: 'normal',
    seed: Math.floor(rng() * 1_000_000_000),
  };
}

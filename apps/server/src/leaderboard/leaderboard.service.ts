import { BadRequestException, ForbiddenException, GoneException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  CITIES,
  type DailyChallenge,
  dailyChallenge,
  dailyDate,
  dayBefore,
  DIFFICULTIES,
  type Difficulty,
  type GameMove,
  getPathogen,
  isDailyDate,
  PATHOGENS,
  POLICIES,
  type PolicyId,
  replayGame,
  scoreGame,
} from '@viralnet/engine';
import { type GameReplay, LEADERBOARD_STORE, type LeaderboardEntry, type LeaderboardStore, type SameGame } from './leaderboard.store.js';

export type { LeaderboardEntry } from './leaderboard.store.js';

/** At most this many moves per game. A normal game has a few dozen. */
export const MAX_MOVES = 200;
const MAX_DAY = 180;
const MAX_SEED = 2 ** 31 - 1;

export interface Submission {
  pathogenId: string;
  originCityId: string;
  difficulty: Difficulty;
  seed: number;
  moves: GameMove[];
}

export interface SubmitResult {
  entry: LeaderboardEntry;
  /** Place of the player's best game on that difficulty (1 = first). */
  rank: number;
  /** True when this game is now the player's best on that difficulty. */
  best: boolean;
  /** Set when the game was a daily challenge: which day, and the player's place on that day. */
  daily: { date: string; rank: number } | null;
}

const REFUSED: Record<string, string> = {
  order: 'the moves are not in order of days',
  locked: 'that measure was not available yet',
  budget: 'there was not enough money',
  over: 'the game was already over',
  unknown: 'there is no such measure',
};

/**
 * Command Center leaderboard (FR-10). The browser sends only the game setup and the moves;
 * the server replays the game with the shared engine and scores it itself.
 */
@Injectable()
export class LeaderboardService {
  constructor(@Inject(LEADERBOARD_STORE) private readonly store: LeaderboardStore) {}

  async submit(body: unknown, userId: string): Promise<SubmitResult> {
    const game = parseSubmission(body);
    const replay = replayGame(
      {
        disease: getPathogen(game.pathogenId),
        originCityId: game.originCityId,
        difficulty: game.difficulty,
        seed: game.seed,
      },
      game.moves,
    );
    if (!replay.ok) {
      throw new BadRequestException(`Move ${replay.index + 1} is not possible: ${REFUSED[replay.reason]}`);
    }
    const score = scoreGame(replay.game);
    const entry = await this.store.insert({
      userId,
      difficulty: game.difficulty,
      pathogen: game.pathogenId,
      originCityId: game.originCityId,
      seed: game.seed,
      moves: game.moves,
      score: score.score,
      grade: score.grade,
      deaths: score.deaths,
      livesSaved: score.livesSaved,
      days: score.days,
      endReason: replay.game.endReason ?? 'time',
    });
    const board = await this.store.top(game.difficulty, Number.MAX_SAFE_INTEGER);
    const index = board.findIndex((e) => e.userId === userId);
    return { entry, rank: index + 1, best: board[index]?.id === entry.id, daily: await this.dailyRank(game, userId) };
  }

  /**
   * Nothing marks a daily game: it simply has the setup and seed of that day. Yesterday counts too,
   * for a game that was started before midnight.
   */
  private async dailyRank(game: Submission, userId: string): Promise<SubmitResult['daily']> {
    const today = dailyDate(new Date());
    const challenge = [today, dayBefore(today)].map(dailyChallenge).find((c) => isGameOf(c, game));
    if (!challenge) return null;
    const board = await this.store.top(challenge.difficulty, Number.MAX_SAFE_INTEGER, sameGame(challenge));
    return { date: challenge.date, rank: board.findIndex((e) => e.userId === userId) + 1 };
  }

  /** Everybody's best try at the challenge of one day (today when no date is given). */
  async daily(date: unknown = dailyDate(new Date())): Promise<LeaderboardEntry[]> {
    if (!isDailyDate(date)) throw new BadRequestException('date must be a real date like 2026-12-27');
    const challenge = dailyChallenge(date);
    return this.store.top(challenge.difficulty, 100, sameGame(challenge));
  }

  /**
   * One game with its moves, to watch it. The daily challenge of today stays closed for other
   * players, because anybody could copy the best game. A game from before the rules or the numbers
   * changed plays out differently now, so it is refused instead of shown wrong.
   */
  async replay(id: string, userId?: string): Promise<GameReplay> {
    const game = await this.store.find(id);
    if (!game) throw new NotFoundException('There is no such game');
    const setup = { pathogenId: game.pathogen, originCityId: game.originCityId, difficulty: game.difficulty, seed: game.seed };
    if (game.userId !== userId && isGameOf(dailyChallenge(dailyDate(new Date())), setup)) {
      throw new ForbiddenException("Games of today's challenge can be watched from tomorrow");
    }
    if (!PATHOGENS.some((p) => p.id === game.pathogen) || !CITIES.some((c) => c.id === game.originCityId)) throw tooOld();
    const again = replayGame({ ...setup, disease: getPathogen(game.pathogen) }, game.moves);
    if (!again.ok || scoreGame(again.game).score !== game.score || again.game.world.day !== game.days) throw tooOld();
    return game;
  }

  /** All games of one player, newest first: the history on the profile. */
  mine(userId: string): Promise<LeaderboardEntry[]> {
    return this.store.listByUser(userId);
  }

  async top(difficulty: unknown, limit: unknown): Promise<LeaderboardEntry[]> {
    const d = difficulty ?? 'normal';
    if (!isDifficulty(d)) throw new BadRequestException('difficulty must be easy, normal or hard');
    const n = limit === undefined ? 20 : Number(limit);
    if (!Number.isInteger(n) || n < 1 || n > 100) throw new BadRequestException('limit must be a whole number from 1 to 100');
    return this.store.top(d, n);
  }
}

function sameGame(c: DailyChallenge): SameGame {
  return { pathogen: c.pathogenId, originCityId: c.originCityId, seed: c.seed };
}

function tooOld(): GoneException {
  return new GoneException('This game was played with older rules and can not be shown any more');
}

function isGameOf(c: DailyChallenge, game: Omit<Submission, 'moves'>): boolean {
  return (
    c.seed === game.seed &&
    c.pathogenId === game.pathogenId &&
    c.originCityId === game.originCityId &&
    c.difficulty === game.difficulty
  );
}

function isDifficulty(value: unknown): value is Difficulty {
  return typeof value === 'string' && Object.hasOwn(DIFFICULTIES, value);
}

/** Checks the shape of a submitted game. Whether the moves were possible is checked by the replay. */
export function parseSubmission(body: unknown): Submission {
  if (typeof body !== 'object' || body === null) throw new BadRequestException('Send the game as JSON');
  const b = body as Record<string, unknown>;
  if (!PATHOGENS.some((p) => p.id === b['pathogenId'])) throw new BadRequestException('Unknown disease');
  if (!CITIES.some((c) => c.id === b['originCityId'])) throw new BadRequestException('Unknown starting city');
  if (!isDifficulty(b['difficulty'])) throw new BadRequestException('difficulty must be easy, normal or hard');
  const seed = b['seed'];
  if (typeof seed !== 'number' || !Number.isInteger(seed) || seed < 0 || seed > MAX_SEED) {
    throw new BadRequestException('seed must be a whole number from 0 to 2147483647');
  }
  const moves = b['moves'];
  if (!Array.isArray(moves)) throw new BadRequestException('moves must be a list');
  if (moves.length > MAX_MOVES) throw new BadRequestException(`A game can have at most ${MAX_MOVES} moves`);
  const parsed = moves.map((m: unknown, i): GameMove => {
    const move = (typeof m === 'object' && m !== null ? m : {}) as Record<string, unknown>;
    const day = move['day'];
    if (typeof day !== 'number' || !Number.isInteger(day) || day < 0 || day > MAX_DAY) {
      throw new BadRequestException(`Move ${i + 1}: day must be a whole number from 0 to ${MAX_DAY}`);
    }
    if (!POLICIES.some((p) => p.id === move['policyId'])) throw new BadRequestException(`Move ${i + 1}: unknown measure`);
    return { day, policyId: move['policyId'] as PolicyId };
  });
  return {
    pathogenId: b['pathogenId'] as string,
    originCityId: b['originCityId'] as string,
    difficulty: b['difficulty'],
    seed,
    moves: parsed,
  };
}

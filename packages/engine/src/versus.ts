import {
  applyMutation,
  createGame,
  type GameConfig,
  type GameEvent,
  type GameState,
  MUTATION_RULES,
  type MutationKind,
  MUTATIONS,
  type PolicyId,
  scoreGame,
  stepGame,
  togglePolicy,
} from './game.js';

/**
 * "Virus vs Ministry" (FR-12): two players share one Command Center game. The Ministry uses the
 * same measures as the solo game. The Virus earns spread points from the people it infects and
 * spends them on new outbreaks and on mutations, which it chooses instead of the random roll.
 * The server runs this, so both players see the same epidemic and nobody can cheat.
 */
export type Side = 'ministry' | 'virus';

export const VIRUS_RULES = {
  /** Enough for one outbreak right away, so the Virus has an opening move. */
  startPoints: 15,
  /** Every day the Virus gets this much, plus a point for every `infectionsPerPoint` new infections… */
  pointsPerDay: 1,
  infectionsPerPoint: 500,
  /** …but at most this many points a day, so a huge wave doesn't make it unstoppable. */
  maxPointsPerDay: 8,
  outbreakCost: 12,
  /** People who catch the virus in the chosen city when the Virus starts an outbreak there. */
  outbreakSize: 30,
  mutationCost: 40,
} as const;

export type VersusAction =
  | { side: 'ministry'; type: 'policy'; policyId: PolicyId }
  | { side: 'virus'; type: 'outbreak'; cityId: string }
  | { side: 'virus'; type: 'mutate'; kind: MutationKind };

export type VersusRefusal = 'over' | 'locked' | 'budget' | 'points' | 'too_early' | 'used' | 'unknown';

export type VersusResult = { ok: true; events: GameEvent[] } | { ok: false; reason: VersusRefusal };

export interface VersusState {
  game: GameState;
  virusPoints: number;
}

export function createVersus(config: Omit<GameConfig, 'randomMutations'>): VersusState {
  return { game: createGame({ ...config, randomMutations: false }), virusPoints: VIRUS_RULES.startPoints };
}

/** Advances one day; the Virus earns its points from that day's new infections. */
export function stepVersus(v: VersusState): GameEvent[] {
  const events = stepGame(v.game);
  const history = v.game.world.history.newInfections;
  const today = history[history.length - 1] ?? 0;
  const earned = VIRUS_RULES.pointsPerDay + Math.floor(today / VIRUS_RULES.infectionsPerPoint);
  v.virusPoints += Math.min(VIRUS_RULES.maxPointsPerDay, earned);
  return events;
}

/** Applies one player's move between two days. Refused moves change nothing. */
export function applyVersusAction(v: VersusState, action: VersusAction): VersusResult {
  const { game } = v;
  if (game.status !== 'running') return { ok: false, reason: 'over' };
  const day = game.world.day;

  if (action.side === 'ministry') {
    if (action.type !== 'policy') return { ok: false, reason: 'unknown' };
    const result = togglePolicy(game, action.policyId);
    return result.ok ? { ok: true, events: [result.event] } : { ok: false, reason: result.reason };
  }

  if (action.type === 'outbreak') {
    const city = game.world.cities.find((c) => c.id === action.cityId);
    if (!city) return { ok: false, reason: 'unknown' };
    if (v.virusPoints < VIRUS_RULES.outbreakCost) return { ok: false, reason: 'points' };
    const infected = Math.min(VIRUS_RULES.outbreakSize, city.S);
    city.S -= infected;
    city.I += infected;
    city.cumulativeInfected += infected;
    if (city.firstCaseDay === null && infected > 0) city.firstCaseDay = day;
    v.virusPoints -= VIRUS_RULES.outbreakCost;
    const event: GameEvent = { day, type: 'virus_outbreak', cityId: city.id, value: infected };
    game.log.push(event);
    return { ok: true, events: [event] };
  }

  if (action.type === 'mutate') {
    if (!(action.kind in MUTATIONS)) return { ok: false, reason: 'unknown' };
    if (day < MUTATION_RULES.firstDay) return { ok: false, reason: 'too_early' };
    if (game.variants.some((x) => x.kind === action.kind)) return { ok: false, reason: 'used' };
    if (v.virusPoints < VIRUS_RULES.mutationCost) return { ok: false, reason: 'points' };
    v.virusPoints -= VIRUS_RULES.mutationCost;
    const variant = applyMutation(game, action.kind, game.mutationRng);
    const event: GameEvent = {
      day,
      type: 'mutation',
      cityId: variant.cityId,
      variant: variant.kind,
      value: game.variants.length,
      ...(variant.kind === 'escape' ? { count: variant.lostProtection } : {}),
    };
    game.log.push(event);
    return { ok: true, events: [event] };
  }
  return { ok: false, reason: 'unknown' };
}

export interface VersusScore {
  ministry: number;
  virus: number;
  winner: Side;
}

/**
 * The Ministry gets the solo game's score (0–1000); the Virus gets the rest. A tie goes to the
 * Ministry, which has the harder job of the two. When the government falls, the Virus wins: the
 * game ends early then, with few deaths, so a full score would reward losing all trust on purpose.
 * Without trust the solo score is at most 800, so half of it is always less than the Virus has.
 */
export function scoreVersus(v: VersusState): VersusScore {
  const score = scoreGame(v.game).score;
  const ministry = v.game.endReason === 'trust' ? Math.round(score / 2) : score;
  const virus = 1000 - ministry;
  return { ministry, virus, winner: ministry >= virus ? 'ministry' : 'virus' };
}

import { binomial, createRng, type Rng } from './rng.js';
import type { DiseaseParams } from './types.js';
import { createWorld, nationalTotals, stepWorld, NO_MODIFIERS, type StepModifiers, type WorldState } from './world.js';

/**
 * Command Center game rules. The player runs the Ministry of Health:
 * every measure costs money per day and changes public trust, and low
 * trust makes people follow the rules less.
 */
export type PolicyId =
  | 'masks'
  | 'schools'
  | 'distancing'
  | 'travel'
  | 'lockdown'
  | 'testing'
  | 'hospitals'
  | 'vaccination'
  | 'campaign';

export interface PolicyDef {
  id: PolicyId;
  /** Cost in millions of MKD per day. */
  costPerDay: number;
  /** Change in public trust per day while active. */
  trustPerDay: number;
  transmission?: number;
  mobility?: number;
  capacity?: number;
  vaccinationRate?: number;
  compliance?: number;
  /** First day the measure is available (vaccines need research). */
  unlockDay?: number;
}

export const VACCINE_DAY = 60;

export const POLICIES: readonly PolicyDef[] = [
  { id: 'masks', costPerDay: 2, trustPerDay: -0.05, transmission: 0.8 },
  { id: 'testing', costPerDay: 9, trustPerDay: 0.05, transmission: 0.85 },
  { id: 'distancing', costPerDay: 4, trustPerDay: -0.2, transmission: 0.8 },
  { id: 'schools', costPerDay: 6, trustPerDay: -0.25, transmission: 0.85 },
  { id: 'travel', costPerDay: 8, trustPerDay: -0.3, mobility: 0.2 },
  { id: 'lockdown', costPerDay: 35, trustPerDay: -1.2, transmission: 0.45, mobility: 0.3 },
  { id: 'hospitals', costPerDay: 12, trustPerDay: 0.1, capacity: 1.6 },
  { id: 'vaccination', costPerDay: 20, trustPerDay: 0.15, vaccinationRate: 0.005, unlockDay: VACCINE_DAY },
  { id: 'campaign', costPerDay: 3, trustPerDay: 0.25, compliance: 0.15 },
];

/**
 * Virus mutations (FR-09). The more people are infected, the more likely a
 * new variant appears. Testing & tracing (genomic surveillance) halves the
 * chance. Each variant makes the disease worse in one way.
 */
export type MutationKind = 'contagious' | 'deadly' | 'escape';

export interface Variant {
  day: number;
  kind: MutationKind;
  cityId: string;
  /** People who were protected by the vaccine and are not any more (escape variant). */
  lostProtection: number;
}

export const MUTATIONS: Record<
  MutationKind,
  { r0?: number; ifr?: number; vaccineEfficacy?: number; lostProtection?: number }
> = {
  contagious: { r0: 1.3 },
  deadly: { ifr: 1.6 },
  /** New vaccinations protect half as well, and about half of the people already vaccinated lose their protection. */
  escape: { vaccineEfficacy: 0.5, lostProtection: 0.5 },
};

export const MUTATION_RULES = {
  firstDay: 20,
  minGapDays: 30,
  /** Daily chance per actively infected person. */
  chancePerInfected: 1 / 2_000_000,
  maxDailyChance: 0.05,
  testingFactor: 0.5,
} as const;

const MUTATION_KINDS = Object.keys(MUTATIONS) as MutationKind[];

/** Where mutation state lives: in a game, and in the do-nothing baseline runs. */
export interface Mutable {
  world: WorldState;
  variants: Variant[];
  vaccineEfficacy: number;
}

/** Rolls for a new variant at the end of a day. Mutates `target` and returns the variant, if any. */
export function maybeMutate(target: Mutable, rng: Rng, testing: boolean): Variant | null {
  const { world, variants } = target;
  const R = MUTATION_RULES;
  if (variants.length >= MUTATION_KINDS.length || world.day < R.firstDay) return null;
  const last = variants[variants.length - 1];
  if (last && world.day - last.day < R.minGapDays) return null;

  const t = nationalTotals(world);
  const chance = Math.min(R.maxDailyChance, t.I * R.chancePerInfected) * (testing ? R.testingFactor : 1);
  if (rng() >= chance) return null;

  // Each kind appears at most once.
  const pool = MUTATION_KINDS.filter((k) => !variants.some((v) => v.kind === k));
  const kind = pool[Math.floor(rng() * pool.length)];
  return applyMutation(target, kind, rng);
}

/**
 * Makes the disease change into a new variant of this kind, in the city with the most cases.
 * Used by the random roll above and by the Virus player in a versus game.
 */
export function applyMutation(target: Mutable, kind: MutationKind, rng: Rng): Variant {
  const { world, variants } = target;
  const city = world.cities.reduce((a, b) => (b.I > a.I ? b : a));
  const effect = MUTATIONS[kind];

  world.disease = {
    ...world.disease,
    r0: world.disease.r0 * (effect.r0 ?? 1),
    ifr: Math.min(1, world.disease.ifr * (effect.ifr ?? 1)),
  };
  target.vaccineEfficacy *= effect.vaccineEfficacy ?? 1;

  // Vaccinated people are counted in R (and in V). Those who lose their protection go back to S.
  // People who recovered from the virus keep theirs.
  let lostProtection = 0;
  if (effect.lostProtection) {
    for (const c of world.cities) {
      const lost = binomial(rng, c.V, effect.lostProtection);
      c.V -= lost;
      c.R -= lost;
      c.S += lost;
      lostProtection += lost;
    }
  }
  const variant: Variant = { day: world.day, kind, cityId: city.id, lostProtection };
  variants.push(variant);
  return variant;
}

export type Difficulty = 'easy' | 'normal' | 'hard';

export const DIFFICULTIES: Record<Difficulty, { budget: number; trust: number; initialInfected: number }> = {
  easy: { budget: 4000, trust: 80, initialInfected: 10 },
  normal: { budget: 3000, trust: 70, initialInfected: 20 },
  hard: { budget: 2200, trust: 60, initialInfected: 40 },
};

export interface GameConfig {
  disease: DiseaseParams;
  originCityId: string;
  difficulty: Difficulty;
  seed: number;
  maxDays?: number;
  /** False in a versus game, where the Virus player chooses the mutations. Default true. */
  randomMutations?: boolean;
}

export type GameEventType =
  | 'outbreak_start'
  | 'first_case'
  | 'hospitals_full'
  | 'hospitals_recovered'
  | 'infected_milestone'
  | 'deaths_milestone'
  | 'vaccine_ready'
  | 'policy_on'
  | 'policy_off'
  | 'trust_low'
  | 'bankrupt'
  | 'peak_passed'
  | 'mutation'
  | 'virus_outbreak'
  | 'game_over';

export interface GameEvent {
  day: number;
  type: GameEventType;
  cityId?: string;
  policyId?: PolicyId;
  value?: number;
  variant?: MutationKind;
  /** For an escape variant: how many people lost their vaccine protection. */
  count?: number;
}

export type EndReason = 'time' | 'contained' | 'trust';

export interface GameState {
  config: Required<GameConfig>;
  world: WorldState;
  rng: Rng;
  budget: number;
  startBudget: number;
  trust: number;
  active: Record<PolicyId, boolean>;
  status: 'running' | 'over';
  endReason: EndReason | null;
  log: GameEvent[];
  baseline: { deaths: number; infected: number };
  peakActive: number;
  peakPassed: boolean;
  trustLowWarned: boolean;
  infectedMilestone: number;
  deathsMilestone: number;
  variants: Variant[];
  /** 1 = vaccines work fully; escape variants lower it. */
  vaccineEfficacy: number;
  /** Separate stream so mutations do not change the epidemic's own random numbers. */
  mutationRng: Rng;
}

export type ToggleResult = { ok: true; event: GameEvent } | { ok: false; reason: 'locked' | 'budget' | 'over' };

const INFECTED_MILESTONES = [100, 1000, 10000, 50000, 100000];
const DEATH_MILESTONES = [10, 100, 1000, 5000];

function noPolicies(): Record<PolicyId, boolean> {
  return Object.fromEntries(POLICIES.map((p) => [p.id, false])) as Record<PolicyId, boolean>;
}

export function getPolicy(id: PolicyId): PolicyDef {
  const p = POLICIES.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown policy ${id}`);
  return p;
}

export function createGame(config: GameConfig): GameState {
  const full: Required<GameConfig> = { maxDays: 180, randomMutations: true, ...config };
  const settings = DIFFICULTIES[full.difficulty];
  const world = createWorld({
    disease: full.disease,
    originCityId: full.originCityId,
    initialInfected: settings.initialInfected,
  });
  const game: GameState = {
    config: full,
    world,
    rng: createRng(full.seed),
    budget: settings.budget,
    startBudget: settings.budget,
    trust: settings.trust,
    active: noPolicies(),
    status: 'running',
    endReason: null,
    log: [{ day: 0, type: 'outbreak_start', cityId: full.originCityId, value: settings.initialInfected }],
    baseline: simulateBaseline(full),
    peakActive: 0,
    peakPassed: false,
    trustLowWarned: false,
    infectedMilestone: 0,
    deathsMilestone: 0,
    variants: [],
    vaccineEfficacy: 1,
    mutationRng: createRng(full.seed + 7919),
  };
  return game;
}

/** What happens if the government does nothing: median of 5 runs. Used for "lives saved". */
export function simulateBaseline(config: Required<GameConfig>): { deaths: number; infected: number } {
  const deaths: number[] = [];
  const infected: number[] = [];
  for (let k = 0; k < 5; k++) {
    const world = createWorld({
      disease: config.disease,
      originCityId: config.originCityId,
      initialInfected: DIFFICULTIES[config.difficulty].initialInfected,
    });
    const rng = createRng(config.seed + 1000 + k * 97);
    const mutationRng = createRng(config.seed + 7919 + k * 97);
    const mutable: Mutable = { world, variants: [], vaccineEfficacy: 1 };
    for (let d = 0; d < config.maxDays; d++) {
      stepWorld(world, NO_MODIFIERS, rng);
      maybeMutate(mutable, mutationRng, false);
    }
    const t = nationalTotals(world);
    deaths.push(t.D);
    infected.push(t.cumulativeInfected);
  }
  const median = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  return { deaths: median(deaths), infected: median(infected) };
}

/** How well people follow the rules (0..1), driven by trust. */
export function compliance(game: Pick<GameState, 'trust' | 'active'>): number {
  const campaign = game.active.campaign ? (getPolicy('campaign').compliance ?? 0) : 0;
  return Math.max(0, Math.min(1, 0.4 + (0.6 * game.trust) / 100 + campaign));
}

export function computeModifiers(game: Pick<GameState, 'trust' | 'active'> & { vaccineEfficacy?: number }): StepModifiers {
  const c = compliance(game);
  const mods: StepModifiers = { ...NO_MODIFIERS, vaccineEfficacy: game.vaccineEfficacy ?? 1 };
  for (const p of POLICIES) {
    if (!game.active[p.id]) continue;
    if (p.transmission !== undefined) mods.transmission *= 1 - (1 - p.transmission) * c;
    if (p.mobility !== undefined) mods.mobility *= 1 - (1 - p.mobility) * c;
    if (p.capacity !== undefined) mods.capacity *= p.capacity;
    if (p.vaccinationRate !== undefined) mods.vaccinationRate = 1 - (1 - mods.vaccinationRate) * (1 - p.vaccinationRate);
  }
  return mods;
}

export function dailyCost(active: Record<PolicyId, boolean>): number {
  return POLICIES.reduce((sum, p) => sum + (active[p.id] ? p.costPerDay : 0), 0);
}

export function isUnlocked(game: GameState, id: PolicyId): boolean {
  return game.world.day >= (getPolicy(id).unlockDay ?? 0);
}

export function togglePolicy(game: GameState, id: PolicyId): ToggleResult {
  if (game.status !== 'running') return { ok: false, reason: 'over' };
  const turningOn = !game.active[id];
  if (turningOn && !isUnlocked(game, id)) return { ok: false, reason: 'locked' };
  if (turningOn && game.budget < getPolicy(id).costPerDay) return { ok: false, reason: 'budget' };
  game.active[id] = turningOn;
  const event: GameEvent = { day: game.world.day, type: turningOn ? 'policy_on' : 'policy_off', policyId: id };
  game.log.push(event);
  return { ok: true, event };
}

/** Advances the game by one day and returns the new events (also appended to game.log). */
export function stepGame(game: GameState): GameEvent[] {
  if (game.status !== 'running') return [];
  const events: GameEvent[] = [];
  const day = game.world.day + 1;

  if (day === VACCINE_DAY) events.push({ day, type: 'vaccine_ready' });

  let cost = dailyCost(game.active);
  if (cost > game.budget) {
    for (const p of POLICIES) if (p.costPerDay > 0) game.active[p.id] = false;
    events.push({ day, type: 'bankrupt' });
    cost = 0;
  }
  game.budget = Math.max(0, game.budget - cost);

  const worldEvents = stepWorld(game.world, computeModifiers(game), game.rng);
  for (const e of worldEvents) events.push({ day, type: e.type, cityId: e.cityId });

  const variant = game.config.randomMutations ? maybeMutate(game, game.mutationRng, game.active.testing) : null;
  if (variant) {
    events.push({
      day,
      type: 'mutation',
      cityId: variant.cityId,
      variant: variant.kind,
      value: game.variants.length,
      ...(variant.kind === 'escape' ? { count: variant.lostProtection } : {}),
    });
  }

  // Public trust: measures move it, overloaded hospitals hurt it, it slowly drifts back toward 60.
  const t = nationalTotals(game.world);
  const overloadedCities = game.world.cities.filter((c) => c.overloaded).length;
  let trustDelta = (60 - game.trust) * 0.01 - Math.min(0.6, overloadedCities * 0.15);
  for (const p of POLICIES) if (game.active[p.id]) trustDelta += p.trustPerDay;
  game.trust = Math.max(0, Math.min(100, game.trust + trustDelta));

  if (game.trust < 30 && !game.trustLowWarned) {
    game.trustLowWarned = true;
    events.push({ day, type: 'trust_low', value: Math.round(game.trust) });
  }
  if (game.trust >= 40) game.trustLowWarned = false;

  const active = t.E + t.I;
  while (game.infectedMilestone < INFECTED_MILESTONES.length && t.I >= INFECTED_MILESTONES[game.infectedMilestone]) {
    events.push({ day, type: 'infected_milestone', value: INFECTED_MILESTONES[game.infectedMilestone] });
    game.infectedMilestone++;
  }
  while (game.deathsMilestone < DEATH_MILESTONES.length && t.D >= DEATH_MILESTONES[game.deathsMilestone]) {
    events.push({ day, type: 'deaths_milestone', value: DEATH_MILESTONES[game.deathsMilestone] });
    game.deathsMilestone++;
  }

  game.peakActive = Math.max(game.peakActive, active);
  if (!game.peakPassed && game.peakActive > 500 && active < game.peakActive * 0.8) {
    game.peakPassed = true;
    events.push({ day, type: 'peak_passed', value: Math.round(game.peakActive) });
  }

  let endReason: EndReason | null = null;
  if (game.trust <= 0) endReason = 'trust';
  else if (active === 0 && day > 5) endReason = 'contained';
  else if (day >= game.config.maxDays) endReason = 'time';
  if (endReason) {
    game.status = 'over';
    game.endReason = endReason;
    events.push({ day, type: 'game_over' });
  }

  game.log.push(...events);
  return events;
}

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D' | 'F';

/** The grade for a score from 0 to 1000. A game that ends without public trust gets F instead. */
export function gradeOf(score: number): Grade {
  return score >= 850 ? 'S' : score >= 700 ? 'A' : score >= 550 ? 'B' : score >= 400 ? 'C' : 'D';
}

export interface GameScore {
  score: number;
  grade: Grade;
  livesSaved: number;
  deaths: number;
  infected: number;
  baselineDeaths: number;
  baselineInfected: number;
  budgetLeft: number;
  trust: number;
  days: number;
}

export function scoreGame(game: GameState): GameScore {
  const t = nationalTotals(game.world);
  const { deaths: baselineDeaths, infected: baselineInfected } = game.baseline;
  const savedRatio =
    baselineDeaths >= 20
      ? Math.max(0, 1 - t.D / baselineDeaths)
      : Math.max(0, 1 - t.cumulativeInfected / Math.max(1, baselineInfected));
  const budgetRatio = game.budget / game.startBudget;
  let score = savedRatio * 600 + game.trust * 2 + budgetRatio * 200 + (game.endReason === 'contained' ? 100 : 0);
  score = Math.round(Math.min(1000, score));
  const grade: Grade = game.endReason === 'trust' ? 'F' : gradeOf(score);
  return {
    score,
    grade,
    livesSaved: Math.max(0, Math.round(baselineDeaths - t.D)),
    deaths: t.D,
    infected: t.cumulativeInfected,
    baselineDeaths,
    baselineInfected,
    budgetLeft: Math.round(game.budget),
    trust: Math.round(game.trust),
    days: game.world.day,
  };
}

/** One player action: a measure switched on or off before that day was simulated. */
export interface GameMove {
  day: number;
  policyId: PolicyId;
}

export type ReplayResult =
  | { ok: true; game: GameState }
  | { ok: false; reason: 'order' | 'locked' | 'budget' | 'over' | 'unknown'; index: number };

/**
 * Plays a whole game again from its setup and the player's moves, the same
 * way the live game does: on each day the moves for that day are applied in
 * order, then the day is simulated. Same config and moves give the same
 * game, so a server can score a game itself instead of trusting a client.
 */
export function replayGame(config: GameConfig, moves: readonly GameMove[]): ReplayResult {
  const game = createGame(config);
  let next = 0;
  while (game.status === 'running') {
    while (next < moves.length && moves[next].day === game.world.day) {
      const move = moves[next];
      if (!POLICIES.some((p) => p.id === move.policyId)) return { ok: false, reason: 'unknown', index: next };
      const result = togglePolicy(game, move.policyId);
      if (!result.ok) return { ok: false, reason: result.reason, index: next };
      next++;
    }
    if (next < moves.length && moves[next].day < game.world.day) return { ok: false, reason: 'order', index: next };
    stepGame(game);
  }
  if (next < moves.length) return { ok: false, reason: 'over', index: next };
  return { ok: true, game };
}

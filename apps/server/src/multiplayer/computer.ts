import {
  dailyCost,
  type Difficulty,
  getPolicy,
  isUnlocked,
  type MutationKind,
  nationalTotals,
  POLICIES,
  type PolicyId,
  type Rng,
  type Side,
  type VersusAction,
  type VersusState,
  VIRUS_RULES,
} from '@viralnet/engine';

/**
 * The computer player in Virus vs Ministry. It sees the same game as a person, makes the same moves
 * and the engine checks them the same way, so it can't cheat. It makes at most one move a day, so
 * the list of moves stays readable.
 */

/** How many days pass between two decisions: an easy opponent reacts slowly. */
const THINKS_EVERY: Record<Difficulty, number> = { easy: 12, normal: 6, hard: 2 };
/** The day of its first mutation, and the days between two. Mutations decide most games, so an easier opponent waits longer. */
const MUTATIONS_AT: Record<Difficulty, { first: number; gap: number }> = {
  easy: { first: 110, gap: 60 },
  normal: { first: 75, gap: 45 },
  hard: { first: 60, gap: 20 },
};

export function computerMove(v: VersusState, side: Side, level: Difficulty, rng: Rng): VersusAction | null {
  if (v.game.status !== 'running' || v.game.world.day % THINKS_EVERY[level] !== 0) return null;
  return side === 'ministry' ? ministryMove(v, level) : virusMove(v, level, rng);
}

/** From the most useful measure for its price to the least. */
const PRIORITY: readonly PolicyId[] = ['masks', 'campaign', 'distancing', 'vaccination', 'testing', 'schools', 'travel', 'hospitals', 'lockdown'];

/**
 * Decides what it wants to have on, and makes the first change towards that. It spends about what
 * the budget allows for the days that are left, and more when many people are infected.
 */
function ministryMove({ game }: VersusState, level: Difficulty): VersusAction | null {
  const t = nationalTotals(game.world);
  const infected = t.I / t.population;
  const daysLeft = game.config.maxDays - game.world.day;
  // An easy Ministry waits until the epidemic is visible.
  if (level === 'easy' && infected < 0.0005 && dailyCost(game.active) === 0) return null;

  const urgency = infected > 0.01 ? 3 : infected > 0.001 ? 1.7 : 1;
  let left = (game.budget / daysLeft) * urgency;
  const wanted = new Set<PolicyId>();
  for (const id of PRIORITY) {
    const p = getPolicy(id);
    if (!isUnlocked(game, id) || p.costPerDay > left) continue;
    if (id === 'hospitals' && t.hospitalized < t.capacity * 0.6) continue;
    if (id === 'travel' && infected > 0.005) continue; // Already everywhere.
    if (id === 'lockdown' && (infected < 0.004 || game.trust < 35)) continue;
    if (p.trustPerDay < -0.1 && game.trust < 25) continue;
    wanted.add(id);
    left -= p.costPerDay;
  }
  const change = [...PRIORITY].reverse().find((id) => game.active[id] && !wanted.has(id)) ?? PRIORITY.find((id) => wanted.has(id) && !game.active[id]);
  return change ? { side: 'ministry', type: 'policy', policyId: change } : null;
}

/** Outbreaks in big, still healthy cities first, then saves for the mutations. */
function virusMove(v: VersusState, level: Difficulty, rng: Rng): VersusAction | null {
  const { game, virusPoints } = v;
  const day = game.world.day;
  const { first, gap } = MUTATIONS_AT[level];
  const last = game.variants.at(-1);
  const mutatesFrom = last ? last.day + gap : first;
  // Spreading faster is the strongest one: a hard opponent starts with it, the others end with it.
  const order: MutationKind[] = level === 'hard' ? ['contagious', 'deadly', 'escape'] : ['deadly', 'contagious', 'escape'];
  const left = order.filter((k) => !game.variants.some((x) => x.kind === k));
  const t = nationalTotals(game.world);

  // Escaping the vaccine only helps when many people are vaccinated.
  const next = t.V > t.population * 0.08 && left.includes('escape') ? 'escape' : left.find((k) => k !== 'escape');
  if (next && virusPoints >= VIRUS_RULES.mutationCost && day >= mutatesFrom) return { side: 'virus', type: 'mutate', kind: next };

  const opening = day < mutatesFrom - 30;
  const spare = opening || !next ? 0 : VIRUS_RULES.mutationCost;
  if (virusPoints < VIRUS_RULES.outbreakCost + spare) return null;
  // One of the three best cities, so two games are not the same.
  const cities = game.world.cities
    .filter((c) => c.S > c.population * 0.3)
    .sort((a, b) => healthy(b) - healthy(a))
    .slice(0, 3);
  const city = cities[Math.floor(rng() * cities.length)];
  return city ? { side: 'virus', type: 'outbreak', cityId: city.id } : null;
}

/** Healthy people in a city, counting less when the virus is already there. */
function healthy(c: { S: number; I: number; E: number }): number {
  return c.S / (1 + (c.I + c.E) / 20);
}

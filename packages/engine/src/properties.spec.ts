import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { CITIES, topConnections } from './cities.js';
import { quantile, runEnsemble } from './ensemble.js';
import { applyVotes, countVotes } from './audience.js';
import { createGame, type GameMove, gradeOf, POLICIES, replayGame, scoreGame, stepGame, togglePolicy } from './game.js';
import { getPathogen, PATHOGENS } from './pathogens.js';
import { binomial, createRng } from './rng.js';
import { simulate, validateScenario } from './seir.js';
import type { ScenarioConfig } from './types.js';
import { applyVersusAction, createVersus, scoreVersus, stepVersus, type VersusAction } from './versus.js';
import { nationalTotals } from './world.js';

/**
 * Property-based tests: fast-check makes hundreds of random scenarios and games, and the rules
 * below must be true for all of them. When one fails, it prints the smallest example that breaks it.
 */
const seed = fc.integer({ min: 0, max: 2 ** 31 - 1 });
const policyId = fc.constantFrom(...POLICIES.map((p) => p.id));
const cityId = fc.constantFrom(...CITIES.map((c) => c.id));

const scenario: fc.Arbitrary<ScenarioConfig> = fc
  .record({
    population: fc.integer({ min: 100, max: 2_000_000 }),
    infectedShare: fc.double({ min: 0, max: 0.5, noNaN: true }),
    immuneShare: fc.double({ min: 0, max: 0.5, noNaN: true }),
    days: fc.integer({ min: 1, max: 200 }),
    disease: fc.record({
      r0: fc.double({ min: 0, max: 18, noNaN: true }),
      incubationDays: fc.double({ min: 0.5, max: 30, noNaN: true }),
      infectiousDays: fc.double({ min: 0.5, max: 30, noNaN: true }),
      ifr: fc.double({ min: 0, max: 1, noNaN: true }),
    }),
    interventions: fc.array(
      fc.record({
        id: fc.uuid(),
        type: fc.constantFrom('masks', 'distancing', 'schools', 'lockdown', 'vaccination'),
        startDay: fc.integer({ min: 0, max: 200 }),
        endDay: fc.integer({ min: 0, max: 200 }),
      }),
      { maxLength: 6 },
    ),
    seed,
  })
  .map(({ infectedShare, immuneShare, ...rest }) => ({
    ...rest,
    initialInfected: Math.max(1, Math.floor(rest.population * infectedShare)),
    initialImmune: Math.floor(rest.population * immuneShare),
  })) as fc.Arbitrary<ScenarioConfig>;

const game = fc.record({
  disease: fc.constantFrom(...PATHOGENS.map((p) => p.id)).map(getPathogen),
  originCityId: cityId,
  difficulty: fc.constantFrom('easy' as const, 'normal' as const, 'hard' as const),
  seed,
});

/** A plan of what a player tries to do: [day, measure]. Many of these moves will be refused. */
const plan = fc.array(fc.tuple(fc.integer({ min: 0, max: 179 }), policyId), { maxLength: 25 });

describe('Properties of the epidemic model (FR-03–05, NFR-06)', () => {
  it('never creates or loses people, and never counts below zero', () => {
    fc.assert(
      fc.property(scenario, (config) => {
        const { series } = simulate(config);
        for (let day = 0; day <= config.days; day++) {
          const people = [series.S, series.E, series.I, series.R, series.D].map((s) => s[day]);
          expect(people.every((n) => Number.isInteger(n) && n >= 0)).toBe(true);
          expect(people.reduce((a, b) => a + b, 0)).toBe(config.population);
        }
      }),
      { numRuns: 150 },
    );
  });

  it('deaths and vaccinations only go up, and nobody becomes susceptible again', () => {
    fc.assert(
      fc.property(scenario, (config) => {
        const { series } = simulate(config);
        for (let day = 1; day <= config.days; day++) {
          expect(series.D[day] - series.D[day - 1]).toBe(series.newDeaths[day]);
          expect(series.V[day]).toBeGreaterThanOrEqual(series.V[day - 1]);
          expect(series.S[day]).toBeLessThanOrEqual(series.S[day - 1]);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('gives the same epidemic for the same seed', () => {
    fc.assert(
      fc.property(scenario, (config) => {
        expect(simulate(config)).toEqual(simulate({ ...config }));
      }),
      { numRuns: 50 },
    );
  });

  it('keeps every band in order: low, median, high', () => {
    fc.assert(
      fc.property(scenario, fc.integer({ min: 1, max: 12 }), (config, runs) => {
        const { low, median, high } = runEnsemble({ ...config, days: Math.min(config.days, 60) }, { runs });
        median.I.forEach((m, day) => {
          expect(low.I[day]).toBeLessThanOrEqual(m);
          expect(high.I[day]).toBeGreaterThanOrEqual(m);
        });
      }),
      { numRuns: 40 },
    );
  });

  it('refuses every kind of impossible scenario', () => {
    const valid: ScenarioConfig = { population: 1000, initialInfected: 1, days: 10, disease: getPathogen('covid19'), interventions: [] };
    const broken: Partial<ScenarioConfig>[] = [
      { population: 9 },
      { population: Number.NaN },
      { initialInfected: 0 },
      { initialInfected: 1001 },
      { initialImmune: -1 },
      { initialImmune: 1000 },
      { days: 0 },
      { days: 2001 },
      { disease: { ...valid.disease, r0: -1 } },
      { disease: { ...valid.disease, incubationDays: 0 } },
      { disease: { ...valid.disease, infectiousDays: 0 } },
      { disease: { ...valid.disease, ifr: 1.1 } },
    ];
    expect(() => validateScenario(valid)).not.toThrow();
    for (const change of broken) expect(() => validateScenario({ ...valid, ...change }), JSON.stringify(change)).toThrow();
  });
});

describe('Properties of the random numbers', () => {
  it('binomial never gives fewer than none or more than all', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: 0, max: 5_000_000 }), fc.double({ min: 0, max: 1, noNaN: true }), (s, n, p) => {
        const hits = binomial(createRng(s), n, p);
        expect(Number.isInteger(hits)).toBe(true);
        expect(hits).toBeGreaterThanOrEqual(0);
        expect(hits).toBeLessThanOrEqual(n);
      }),
      { numRuns: 1000 },
    );
  });

  it('a quantile lies between the smallest and the largest value', () => {
    expect(quantile([], 0.5)).toBe(0);
    fc.assert(
      fc.property(fc.array(fc.integer(), { minLength: 1 }), fc.double({ min: 0, max: 1, noNaN: true }), (values, q) => {
        const sorted = [...values].sort((a, b) => a - b);
        const result = quantile(sorted, q);
        expect(result).toBeGreaterThanOrEqual(sorted[0]);
        expect(result).toBeLessThanOrEqual(sorted.at(-1)!);
      }),
    );
  });
});

describe('Properties of the games (FR-09, FR-12)', () => {
  it('whatever the player does, the country, the budget, the trust and the score stay possible', () => {
    fc.assert(
      fc.property(game, plan, (config, moves) => {
        const g = createGame(config);
        const people = nationalTotals(g.world).population;
        while (g.status === 'running') {
          for (const [day, id] of moves) if (day === g.world.day) togglePolicy(g, id);
          stepGame(g);
          const t = nationalTotals(g.world);
          expect(t.S + t.E + t.I + t.R + t.D).toBe(people);
          expect(g.budget).toBeGreaterThanOrEqual(0);
          expect(g.budget).toBeLessThanOrEqual(g.startBudget);
          expect(g.trust).toBeGreaterThanOrEqual(0);
          expect(g.trust).toBeLessThanOrEqual(100);
        }
        const { score, grade } = scoreGame(g);
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(1000);
        expect(grade).toBe(g.endReason === 'trust' ? 'F' : gradeOf(score));
      }),
      { numRuns: 60 },
    );
  });

  it('the server always gets the player’s own score from the accepted moves', () => {
    fc.assert(
      fc.property(game, plan, (config, wanted) => {
        const g = createGame(config);
        const accepted: GameMove[] = [];
        while (g.status === 'running') {
          for (const [day, id] of wanted) {
            if (day === g.world.day && togglePolicy(g, id).ok) accepted.push({ day, policyId: id });
          }
          stepGame(g);
        }
        const replay = replayGame(config, accepted);
        expect(replay.ok && scoreGame(replay.game)).toEqual(scoreGame(g));
      }),
      { numRuns: 40 },
    );
  });

  it('Virus vs Ministry survives any mix of moves and always has a winner', () => {
    const action: fc.Arbitrary<VersusAction> = fc.oneof(
      policyId.map((id) => ({ side: 'ministry' as const, type: 'policy' as const, policyId: id })),
      cityId.map((id) => ({ side: 'virus' as const, type: 'outbreak' as const, cityId: id })),
      fc.constantFrom('contagious' as const, 'deadly' as const, 'escape' as const).map((kind) => ({ side: 'virus' as const, type: 'mutate' as const, kind })),
    );
    fc.assert(
      fc.property(game, fc.array(fc.tuple(fc.integer({ min: 0, max: 179 }), action), { maxLength: 40 }), (config, moves) => {
        const v = createVersus(config);
        while (v.game.status === 'running') {
          for (const [day, move] of moves) if (day === v.game.world.day) applyVersusAction(v, move);
          stepVersus(v);
          expect(v.virusPoints).toBeGreaterThanOrEqual(0);
        }
        const score = scoreVersus(v);
        expect(score.ministry + score.virus).toBe(1000);
        expect(['ministry', 'virus']).toContain(score.winner);
      }),
      { numRuns: 40 },
    );
  });

  it('a vote never spends money the country does not have', () => {
    fc.assert(
      fc.property(game, fc.array(fc.uniqueArray(policyId), { maxLength: 40 }), (config, ballots) => {
        const g = createGame(config);
        g.budget = 10;
        applyVotes(g, countVotes(ballots));
        for (const p of POLICIES) if (g.active[p.id]) expect(p.costPerDay).toBeLessThanOrEqual(g.budget);
      }),
    );
  });
});

describe('Travel links on the map (FR-08)', () => {
  it('draws each road once and gives every city at least one', () => {
    const links = topConnections(CITIES, 2);
    const roads = links.map((l) => [l.from, l.to].sort((a, b) => a - b).join('-'));
    expect(new Set(roads).size).toBe(roads.length);
    expect(new Set(links.flatMap((l) => [l.from, l.to])).size).toBe(CITIES.length);
    expect(links.every((l) => l.weight > 0 && l.from !== l.to)).toBe(true);
  });
});

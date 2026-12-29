import { describe, expect, it } from 'vitest';
import {
  binomial,
  CITIES,
  createGame,
  createRng,
  createWorld,
  getPathogen,
  gravityMatrix,
  maybeMutate,
  MUTATION_RULES,
  nationalTotals,
  NO_MODIFIERS,
  replayGame,
  runEnsemble,
  scoreGame,
  seriesToCsv,
  simulate,
  stepGame,
  stepWorld,
  togglePolicy,
  transmissionMultiplier,
  VACCINE_DAY,
  type GameMove,
  type ScenarioConfig,
  type Variant,
} from './index.js';

const covid = getPathogen('covid19');

function scenario(overrides: Partial<ScenarioConfig> = {}): ScenarioConfig {
  return {
    population: 100_000,
    initialInfected: 10,
    days: 250,
    disease: covid,
    interventions: [],
    seed: 7,
    ...overrides,
  };
}

describe('random numbers', () => {
  it('is reproducible for the same seed', () => {
    const a = createRng(123);
    const b = createRng(123);
    for (let i = 0; i < 100; i++) expect(a()).toBe(b());
  });

  it('binomial has the right mean', () => {
    const rng = createRng(1);
    for (const [n, p] of [
      [30, 0.3],
      [10_000, 0.001],
      [100_000, 0.4],
      [1_000, 0.995],
    ]) {
      let sum = 0;
      const samples = 2000;
      for (let i = 0; i < samples; i++) {
        const k = binomial(rng, n, p);
        expect(k).toBeGreaterThanOrEqual(0);
        expect(k).toBeLessThanOrEqual(n);
        sum += k;
      }
      const mean = sum / samples;
      expect(Math.abs(mean - n * p)).toBeLessThan(Math.max(1, n * p * 0.05));
    }
  });
});

describe('SEIR model (FR-03, FR-04)', () => {
  it('never creates or loses people', () => {
    const result = simulate(scenario());
    for (let day = 0; day <= result.days; day++) {
      const { S, E, I, R, D } = result.series;
      expect(S[day] + E[day] + I[day] + R[day] + D[day]).toBe(100_000);
    }
  });

  it('a disease with R0 below 1 dies out', () => {
    const result = simulate(scenario({ disease: { ...covid, r0: 0.6 } }));
    expect(result.summary.attackRate).toBeLessThan(0.01);
  });

  it('an unmitigated COVID-like outbreak infects most people', () => {
    const result = simulate(scenario());
    expect(result.summary.attackRate).toBeGreaterThan(0.75);
    expect(result.summary.attackRate).toBeLessThan(0.99);
    expect(result.summary.deaths).toBeGreaterThan(0);
  });

  it('a lasting lockdown flattens the curve', () => {
    const none = runEnsemble(scenario(), { runs: 20 });
    const lockdown = runEnsemble(
      scenario({ interventions: [{ id: 'l', type: 'lockdown', startDay: 15, endDay: 250 }] }),
      { runs: 20 },
    );
    expect(lockdown.summary.peakInfected.median).toBeLessThan(none.summary.peakInfected.median * 0.4);
  });

  it('a temporary lockdown delays the peak', () => {
    const none = runEnsemble(scenario(), { runs: 20 });
    const lockdown = runEnsemble(
      scenario({ interventions: [{ id: 'l', type: 'lockdown', startDay: 15, endDay: 120 }] }),
      { runs: 20 },
    );
    expect(lockdown.summary.peakDay.median).toBeGreaterThan(none.summary.peakDay.median + 20);
  });

  it('vaccination protects people', () => {
    const result = simulate(scenario({ interventions: [{ id: 'v', type: 'vaccination', startDay: 1, endDay: 250 }] }));
    expect(result.summary.vaccinated).toBeGreaterThan(10_000);
  });

  it('combines overlapping measures', () => {
    const ivs = [
      { id: 'a', type: 'masks' as const, startDay: 0, endDay: 10 },
      { id: 'b', type: 'lockdown' as const, startDay: 5, endDay: 20 },
    ];
    expect(transmissionMultiplier(ivs, 3)).toBeCloseTo(0.8);
    expect(transmissionMultiplier(ivs, 7)).toBeCloseTo(0.8 * 0.45);
    expect(transmissionMultiplier(ivs, 30)).toBe(1);
  });

  it('people who are already immune start in R and shrink the outbreak', () => {
    const fresh = simulate(scenario());
    const later = simulate(scenario({ initialImmune: 40_000 }));
    const { S, E, I, R, D } = later.series;
    expect(R[0]).toBe(40_000);
    expect(S[0]).toBe(100_000 - 40_000 - scenario().initialInfected);
    for (let day = 0; day <= later.days; day++) expect(S[day] + E[day] + I[day] + R[day] + D[day]).toBe(100_000);
    expect(later.summary.attackRate).toBeLessThan(fresh.summary.attackRate - 0.25);
    // R at the start is R0 × the share still susceptible.
    expect(later.series.rt[0]).toBeCloseTo(covid.r0 * (S[0] / 100_000), 9);
  });

  it('with enough people immune, the outbreak dies out (herd immunity)', () => {
    const herd = 1 - 1 / covid.r0;
    const result = simulate(scenario({ initialImmune: Math.round(100_000 * (herd + 0.1)) }));
    expect(result.summary.attackRate).toBeLessThan(0.02);
  });

  it('rejects invalid input', () => {
    expect(() => simulate(scenario({ population: 0 }))).toThrow();
    expect(() => simulate(scenario({ initialInfected: 0 }))).toThrow();
    expect(() => simulate(scenario({ initialImmune: -1 }))).toThrow(/initialImmune/);
    expect(() => simulate(scenario({ initialImmune: 100_000 }))).toThrow(/initialImmune/);
  });
});

describe('ensemble (FR-05)', () => {
  it('keeps low <= median <= high', () => {
    const result = runEnsemble(scenario({ days: 120 }), { runs: 25 });
    for (let day = 0; day <= 120; day++) {
      expect(result.low.I[day]).toBeLessThanOrEqual(result.median.I[day]);
      expect(result.median.I[day]).toBeLessThanOrEqual(result.high.I[day]);
    }
  });

  it('exports CSV', () => {
    const csv = seriesToCsv(simulate(scenario({ days: 5 })).series, ['S', 'I']);
    expect(csv.split('\n')).toHaveLength(7);
    expect(csv.startsWith('day,S,I')).toBe(true);
  });
});

describe('cities and travel (FR-08)', () => {
  it('uses the resident population from the 2021 census', () => {
    const total = CITIES.reduce((sum, c) => sum + c.population, 0);
    expect(CITIES).toHaveLength(20);
    // Sum of the 20 rows in table T-01 of the State Statistical Office.
    expect(total).toBe(1_388_760);
  });

  it('travel shares of each city add up to 1', () => {
    for (const row of gravityMatrix(CITIES)) {
      expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    }
  });

  it('an outbreak in Skopje reaches other cities', () => {
    const world = createWorld({ disease: covid, originCityId: 'skopje', initialInfected: 20 });
    const rng = createRng(3);
    for (let d = 0; d < 90; d++) stepWorld(world, NO_MODIFIERS, rng);
    const reached = world.cities.filter((c) => c.cumulativeInfected > 0).length;
    expect(reached).toBeGreaterThan(10);
    const t = nationalTotals(world);
    expect(t.S + t.E + t.I + t.R + t.D).toBe(t.population);
  });
});

describe('vaccine efficacy (FR-09)', () => {
  /** Thirty days of vaccination with no virus around, so only the vaccine moves people. */
  function vaccinate(efficacy: number) {
    const world = createWorld({ disease: covid, originCityId: 'skopje', initialInfected: 0 });
    const rng = createRng(21);
    for (let d = 0; d < 30; d++) stepWorld(world, { ...NO_MODIFIERS, vaccinationRate: 0.01, vaccineEfficacy: efficacy }, rng);
    return nationalTotals(world);
  }

  it('a weaker vaccine protects fewer people at the same speed', () => {
    const full = vaccinate(1);
    const half = vaccinate(0.5);
    expect(full.V).toBeGreaterThan(100_000);
    expect(half.V / full.V).toBeGreaterThan(0.45);
    expect(half.V / full.V).toBeLessThan(0.6);
  });

  it('never creates or loses people', () => {
    for (const efficacy of [1, 0.5, 0]) {
      const t = vaccinate(efficacy);
      expect(t.S + t.E + t.I + t.R + t.D).toBe(t.population);
    }
    expect(vaccinate(0).V).toBe(0);
  });
});

describe('Command Center game (FR-09, FR-10)', () => {
  const config = { disease: covid, originCityId: 'skopje', difficulty: 'normal' as const, seed: 11 };

  it('charges the budget for active measures', () => {
    const game = createGame(config);
    expect(togglePolicy(game, 'masks').ok).toBe(true);
    const before = game.budget;
    stepGame(game);
    expect(game.budget).toBe(before - 2);
  });

  it('keeps vaccines locked until research is done', () => {
    const game = createGame(config);
    expect(togglePolicy(game, 'vaccination')).toEqual({ ok: false, reason: 'locked' });
    while (game.world.day < VACCINE_DAY && game.status === 'running') stepGame(game);
    expect(game.log.some((e) => e.type === 'vaccine_ready')).toBe(true);
  });

  it('ends and scores the game', () => {
    const game = createGame(config);
    togglePolicy(game, 'masks');
    togglePolicy(game, 'testing');
    togglePolicy(game, 'hospitals');
    let guard = 0;
    while (game.status === 'running' && guard++ < 500) stepGame(game);
    expect(game.status).toBe('over');
    const score = scoreGame(game);
    expect(score.score).toBeGreaterThanOrEqual(0);
    expect(score.score).toBeLessThanOrEqual(1000);
    expect(['S', 'A', 'B', 'C', 'D', 'F']).toContain(score.grade);
  });

  it('mutates the virus when many people are infected', () => {
    const world = createWorld({ disease: covid, originCityId: 'skopje', initialInfected: 20 });
    world.day = MUTATION_RULES.firstDay;
    world.cities[0].I = 500_000;
    const target = { world, variants: [] as Variant[], vaccineEfficacy: 1 };
    const rng = createRng(5);
    let guard = 0;
    while (target.variants.length === 0 && guard++ < 1000) maybeMutate(target, rng, false);
    expect(target.variants).toHaveLength(1);
    const kind = target.variants[0].kind;
    if (kind === 'contagious') expect(world.disease.r0).toBeGreaterThan(covid.r0);
    if (kind === 'deadly') expect(world.disease.ifr).toBeGreaterThan(covid.ifr);
    if (kind === 'escape') expect(target.vaccineEfficacy).toBeLessThan(1);
    expect(covid.r0).toBe(2.8); // presets are never changed
  });

  it('an escape variant takes protection away from about half of the vaccinated', () => {
    const world = createWorld({ disease: covid, originCityId: 'skopje', initialInfected: 0 });
    for (const c of world.cities) {
      const shots = Math.round(c.population * 0.3);
      c.S -= shots;
      c.R += shots;
      c.V += shots;
    }
    world.day = 120;
    world.cities[0].I = 500_000;
    world.cities[0].S -= 500_000;
    const vaccinatedBefore = nationalTotals(world).V;
    // Contagious and deadly have already appeared, so the next variant can only be the escape one.
    const target = {
      world,
      variants: [
        { day: 40, kind: 'contagious', cityId: 'skopje', lostProtection: 0 },
        { day: 80, kind: 'deadly', cityId: 'skopje', lostProtection: 0 },
      ] as Variant[],
      vaccineEfficacy: 1,
    };
    const rng = createRng(9);
    let variant = null;
    for (let i = 0; i < 1000 && !variant; i++) variant = maybeMutate(target, rng, false);
    expect(variant?.kind).toBe('escape');

    const after = nationalTotals(world);
    expect(variant!.lostProtection).toBe(vaccinatedBefore - after.V);
    expect(after.V / vaccinatedBefore).toBeGreaterThan(0.45);
    expect(after.V / vaccinatedBefore).toBeLessThan(0.55);
    expect(after.S + after.E + after.I + after.R + after.D).toBe(after.population);
    expect(target.vaccineEfficacy).toBe(0.5);
  });

  it('never mutates before the first mutation day or without cases', () => {
    const world = createWorld({ disease: covid, originCityId: 'skopje', initialInfected: 0 });
    const target = { world, variants: [] as Variant[], vaccineEfficacy: 1 };
    const rng = createRng(5);
    for (let d = 0; d < 300; d++) expect(maybeMutate(target, rng, false)).toBeNull();
  });

  it('reports mutations in the game log', () => {
    let found = false;
    for (let seed = 1; seed <= 10 && !found; seed++) {
      const game = createGame({ ...config, disease: getPathogen('alphax'), seed });
      while (game.status === 'running') stepGame(game);
      const event = game.log.find((e) => e.type === 'mutation');
      if (event) {
        found = true;
        expect(event.variant).toBe(game.variants[0].kind);
        if (event.variant === 'escape') expect(event.count).toBe(game.variants[0].lostProtection);
        expect(event.day).toBeGreaterThanOrEqual(MUTATION_RULES.firstDay);
      }
    }
    expect(found).toBe(true);
  });

  it('acting saves lives compared to doing nothing', () => {
    const game = createGame(config);
    togglePolicy(game, 'masks');
    togglePolicy(game, 'testing');
    togglePolicy(game, 'distancing');
    togglePolicy(game, 'campaign');
    while (game.status === 'running') stepGame(game);
    expect(scoreGame(game).livesSaved).toBeGreaterThan(0);
  });
});

describe('game replay (FR-10)', () => {
  const config = { disease: covid, originCityId: 'skopje', difficulty: 'normal' as const, seed: 42 };
  const plan: GameMove[] = [
    { day: 0, policyId: 'masks' },
    { day: 0, policyId: 'testing' },
    { day: 12, policyId: 'distancing' },
    { day: 30, policyId: 'campaign' },
    { day: 45, policyId: 'distancing' },
    { day: 60, policyId: 'vaccination' },
    { day: 90, policyId: 'masks' },
  ];

  /** Plays like the browser does: toggles between days, recording each one. */
  function playLive(moves: GameMove[]) {
    const game = createGame(config);
    const recorded: GameMove[] = [];
    let next = 0;
    while (game.status === 'running') {
      while (next < moves.length && moves[next].day === game.world.day) {
        const move = moves[next++];
        if (togglePolicy(game, move.policyId).ok) recorded.push({ day: game.world.day, policyId: move.policyId });
      }
      stepGame(game);
    }
    return { game, recorded };
  }

  it('gives the same score as the game played live', () => {
    const live = playLive(plan);
    const replay = replayGame(config, live.recorded);
    expect(replay.ok).toBe(true);
    if (replay.ok) expect(scoreGame(replay.game)).toEqual(scoreGame(live.game));
  });

  it('a changed move list gives a different game', () => {
    const live = playLive(plan);
    const changed = live.recorded.filter((m) => m.policyId !== 'testing');
    const replay = replayGame(config, changed);
    expect(replay.ok).toBe(true);
    if (replay.ok) expect(scoreGame(replay.game)).not.toEqual(scoreGame(live.game));
  });

  it('rejects moves the game would refuse', () => {
    expect(replayGame(config, [{ day: 3, policyId: 'vaccination' }])).toEqual({ ok: false, reason: 'locked', index: 0 });
    expect(replayGame(config, [{ day: 5, policyId: 'masks' }, { day: 2, policyId: 'schools' }])).toEqual({
      ok: false,
      reason: 'order',
      index: 1,
    });
    expect(replayGame(config, [{ day: 400, policyId: 'masks' }])).toEqual({ ok: false, reason: 'over', index: 0 });
    expect(replayGame(config, [{ day: 0, policyId: 'teleport' as never }])).toEqual({
      ok: false,
      reason: 'unknown',
      index: 0,
    });
  });
});

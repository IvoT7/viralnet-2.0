import { describe, expect, it } from 'vitest';
import {
  applyVersusAction,
  compliance,
  computeModifiers,
  createGame,
  createVersus,
  dailyCost,
  type Difficulty,
  getPathogen,
  getPolicy,
  gradeOf,
  isUnlocked,
  nationalTotals,
  NO_MODIFIERS,
  POLICIES,
  type PolicyId,
  scoreGame,
  scoreVersus,
  stepGame,
  stepVersus,
  togglePolicy,
  VACCINE_DAY,
  VIRUS_RULES,
} from './index.js';

/** The exact numbers of the rules. engine.spec.ts checks that games make sense, this file checks the borders. */
const newGame = (patch: { difficulty?: Difficulty; maxDays?: number; seed?: number } = {}) =>
  createGame({ disease: getPathogen('covid19'), originCityId: 'skopje', difficulty: 'normal', seed: 5, randomMutations: false, ...patch });
type Game = ReturnType<typeof newGame>;

const off = Object.fromEntries(POLICIES.map((p) => [p.id, false])) as Record<PolicyId, boolean>;
const on = (...ids: PolicyId[]) => ({ ...off, ...Object.fromEntries(ids.map((id) => [id, true])) });

/** Nobody is infected any more, so a day changes only money and trust. `sick` people stay in the first city. */
function quiet(game: Game, sick = 0): Game {
  for (const c of game.world.cities) Object.assign(c, { S: 0, E: 0, I: 0, R: c.population, D: 0, V: 0, overloaded: false });
  Object.assign(game.world.cities[0], { I: sick, R: game.world.cities[0].population - sick });
  game.world.disease = { ...game.world.disease, ifr: 0, infectiousDays: 1e9 };
  return game;
}

describe('Rules of the Command Center, exactly (FR-09)', () => {
  it('starts with the money, the trust and the patients of the difficulty', () => {
    const start = (difficulty: Difficulty) => {
      const game = newGame({ difficulty });
      return [game.budget, game.startBudget, game.trust, game.log[0].value, game.world.cities.find((c) => c.id === 'skopje')!.I];
    };
    expect(start('easy')).toEqual([4000, 4000, 80, 10, 10]);
    expect(start('normal')).toEqual([3000, 3000, 70, 20, 20]);
    expect(start('hard')).toEqual([2200, 2200, 60, 40, 40]);
  });

  it('people follow the rules from 40% without trust to 100%, and a campaign adds 15%', () => {
    expect(compliance({ trust: 0, active: off })).toBeCloseTo(0.4);
    expect(compliance({ trust: 50, active: off })).toBeCloseTo(0.7);
    expect(compliance({ trust: 100, active: off })).toBe(1);
    expect(compliance({ trust: 50, active: on('campaign') })).toBeCloseTo(0.85);
    expect(compliance({ trust: 100, active: on('campaign') })).toBe(1);
  });

  it('measures work together, and only as well as people follow them', () => {
    const at = (trust: number, ...ids: PolicyId[]) => computeModifiers({ trust, active: on(...ids) });
    expect(at(50)).toEqual({ ...NO_MODIFIERS, vaccineEfficacy: 1 });
    expect(at(100, 'masks', 'schools').transmission).toBeCloseTo(0.8 * 0.85);
    expect(at(50, 'masks').transmission).toBeCloseTo(1 - 0.2 * 0.7);
    expect(at(100, 'travel', 'lockdown').mobility).toBeCloseTo(0.2 * 0.3);
    // Beds and vaccines don't depend on the trust.
    expect(at(0, 'hospitals').capacity).toBeCloseTo(1.6);
    expect(at(0, 'vaccination').vaccinationRate).toBeCloseTo(0.005);
    expect(computeModifiers({ trust: 50, active: off, vaccineEfficacy: 0.5 }).vaccineEfficacy).toBe(0.5);
  });

  it('a measure can start with exactly enough money, but not with less', () => {
    const game = newGame();
    game.budget = getPolicy('lockdown').costPerDay;
    expect(togglePolicy(game, 'lockdown')).toEqual({ ok: true, event: { day: 0, type: 'policy_on', policyId: 'lockdown' } });
    // Switching off is always possible, also without money.
    game.budget = 0;
    expect(togglePolicy(game, 'lockdown')).toEqual({ ok: true, event: { day: 0, type: 'policy_off', policyId: 'lockdown' } });
    expect(togglePolicy(game, 'masks')).toEqual({ ok: false, reason: 'budget' });
    expect(game.log.map((e) => e.type)).toEqual(['outbreak_start', 'policy_on', 'policy_off']);
  });

  it('spends the last money and then switches everything off', () => {
    const game = quiet(newGame(), 5);
    game.active = on('masks', 'schools');
    expect(dailyCost(game.active)).toBe(8);
    game.budget = 16;
    stepGame(game);
    stepGame(game);
    expect(game.budget).toBe(0);
    expect(game.active).toEqual(on('masks', 'schools'));
    expect(stepGame(game)).toEqual([{ day: 3, type: 'bankrupt' }]);
    expect(game.active).toEqual(off);
    expect(stepGame(game)).toEqual([]);
  });

  it('has vaccines from day 60, and says so once', () => {
    const game = quiet(newGame(), 5);
    const days: number[] = [];
    while (game.world.day < VACCINE_DAY + 5) {
      expect(isUnlocked(game, 'vaccination')).toBe(game.world.day >= VACCINE_DAY);
      for (const e of stepGame(game)) if (e.type === 'vaccine_ready') days.push(e.day);
    }
    expect(days).toEqual([VACCINE_DAY]);
    expect(isUnlocked(game, 'masks')).toBe(true);
  });

  it('trust moves toward 60 and with every measure', () => {
    const after = (trust: number, ...ids: PolicyId[]) => {
      const game = quiet(newGame(), 5);
      Object.assign(game, { trust, active: on(...ids) });
      stepGame(game);
      return game.trust;
    };
    expect(after(60)).toBeCloseTo(60);
    expect(after(70)).toBeCloseTo(69.9);
    expect(after(40)).toBeCloseTo(40.2);
    expect(after(60, 'lockdown', 'campaign')).toBeCloseTo(60 - 1.2 + 0.25);
    expect(after(0.1, 'lockdown')).toBe(0);
    expect(after(100, 'campaign')).toBeLessThanOrEqual(100);
  });

  it('full hospitals cost trust: 0.15 a day for each city, at most 0.6', () => {
    const lost = (cities: number) => {
      const game = quiet(newGame());
      game.trust = 60;
      for (const c of game.world.cities.slice(0, cities)) Object.assign(c, { I: c.population, R: 0 });
      stepGame(game);
      expect(game.world.cities.filter((c) => c.overloaded)).toHaveLength(cities);
      return 60 - game.trust;
    };
    expect(lost(1)).toBeCloseTo(0.15);
    expect(lost(4)).toBeCloseTo(0.6);
    expect(lost(10)).toBeCloseTo(0.6);
  });

  it('warns about low trust below 30, and again only after it was 40', () => {
    const game = quiet(newGame(), 5);
    const warnings = (trust: number) => {
      game.trust = trust;
      return stepGame(game).filter((e) => e.type === 'trust_low').length;
    };
    expect([31, 28, 28, 35, 28, 40, 28].map(warnings)).toEqual([0, 1, 0, 0, 0, 0, 1]);
  });

  it('reports each number of infected people once, also when several are passed in one day', () => {
    const game = quiet(newGame(), 99);
    const news = (sick: number) => {
      quiet(game, sick);
      return stepGame(game).filter((e) => e.type === 'infected_milestone').map((e) => e.value);
    };
    expect([99, 100, 150, 60_000, 99, 100_000, 400_000].map(news)).toEqual([[], [100], [], [1000, 10_000, 50_000], [], [100_000], []]);
  });

  it('reports each number of deaths once', () => {
    const game = quiet(newGame(), 5);
    const news = (deaths: number) => {
      Object.assign(game.world.cities[1], { D: deaths, R: game.world.cities[1].population - deaths });
      return stepGame(game).filter((e) => e.type === 'deaths_milestone').map((e) => e.value);
    };
    expect([9, 10, 99, 1000, 5000, 6000].map(news)).toEqual([[], [10], [], [100, 1000], [5000], []]);
  });

  it('the national curves are the sum of all cities on every day', () => {
    const game = newGame();
    game.active = on('masks');
    while (game.world.day < 70) stepGame(game);
    togglePolicy(game, 'vaccination');
    for (let i = 0; i < 30; i++) stepGame(game);
    const { history, cities } = game.world;
    for (const curve of ['S', 'E', 'I', 'R', 'D', 'V'] as const) {
      expect(history[curve], curve).toHaveLength(101);
      expect(history[curve].at(-1), curve).toBe(cities.reduce((sum, c) => sum + c[curve], 0));
      expect(history[curve].at(-1), curve).toBeGreaterThan(0);
    }
    expect(history.newInfections.reduce((a, b) => a + b, 0) + 20).toBe(cities.reduce((sum, c) => sum + c.cumulativeInfected, 0));
    for (const c of cities) expect([c.history.length, c.history.at(-1)]).toEqual([101, c.I]);
  });

  it('the peak has passed when fewer than 80% are left of more than 500', () => {
    const passed = (...sick: number[]) => {
      const game = newGame();
      return sick.map((n) => stepGame(quiet(game, n)).filter((e) => e.type === 'peak_passed').map((e) => e.value));
    };
    expect(passed(1000, 800, 799, 100)).toEqual([[], [], [1000], []]);
    expect(passed(500, 10)).toEqual([[], []]);
    expect(passed(501, 10)).toEqual([[], [501]]);
  });
});

describe('How a game ends and what it is worth (FR-10)', () => {
  it('ends when nobody is ill any more, but not in the first five days', () => {
    const game = quiet(newGame());
    while (game.status === 'running') stepGame(game);
    expect([game.endReason, game.world.day]).toEqual(['contained', 6]);
    expect(game.log.filter((e) => e.type === 'game_over')).toEqual([{ day: 6, type: 'game_over' }]);
    expect(stepGame(game)).toEqual([]);
    expect(game.world.day).toBe(6);
    expect(togglePolicy(game, 'masks')).toEqual({ ok: false, reason: 'over' });
  });

  it('ends after 180 days, or earlier when the trust is gone', () => {
    const long = quiet(newGame(), 5);
    while (long.status === 'running') stepGame(long);
    expect([long.endReason, long.world.day]).toEqual(['time', 180]);

    const fallen = quiet(newGame(), 5);
    fallen.trust = 0.5;
    fallen.active = on('lockdown');
    stepGame(fallen);
    expect([fallen.status, fallen.endReason]).toEqual(['over', 'trust']);
  });

  const finished = (patch: Partial<Game>, deaths: number, infected = 0) => {
    const game = quiet(newGame());
    Object.assign(game, { trust: 0, budget: 0, endReason: 'time', baseline: { deaths: 1000, infected: 10_000 } }, patch);
    game.world.cities[0].D = deaths;
    for (const c of game.world.cities) c.cumulativeInfected = 0;
    game.world.cities[0].cumulativeInfected = infected;
    return game;
  };

  it('gives 600 points for lives, 200 for trust, 200 for money and 100 for stopping the virus', () => {
    const score = (...args: Parameters<typeof finished>) => scoreGame(finished(...args)).score;
    expect(score({}, 0)).toBe(600);
    expect(score({}, 250)).toBe(450);
    expect(score({}, 1000)).toBe(0);
    expect(score({}, 2000)).toBe(0);
    expect(score({ trust: 100 }, 1000)).toBe(200);
    expect(score({ budget: 1500 }, 1000)).toBe(100);
    expect(score({ budget: 3000 }, 1000)).toBe(200);
    expect(score({ endReason: 'contained' }, 1000)).toBe(100);
    expect(score({ trust: 100, budget: 3000, endReason: 'contained' }, 0)).toBe(1000);
  });

  it('counts infected people instead of deaths when the disease kills almost nobody', () => {
    const score = (deaths: number, infected: number) => scoreGame(finished({ baseline: { deaths, infected: 10_000 } }, 0, infected)).score;
    expect(score(19, 5000)).toBe(300);
    expect(score(20, 5000)).toBe(600);
    expect(score(0, 20_000)).toBe(0);
  });

  it('shows the numbers behind the score', () => {
    expect(scoreGame(finished({ trust: 55.6, budget: 1500.4 }, 250, 4000))).toEqual({
      score: 661,
      grade: 'B',
      livesSaved: 750,
      deaths: 250,
      infected: 4000,
      baselineDeaths: 1000,
      baselineInfected: 10_000,
      budgetLeft: 1500,
      trust: 56,
      days: 0,
    });
    expect(scoreGame(finished({}, 1200)).livesSaved).toBe(0);
  });

  it('has a grade for every score, and F when the government falls', () => {
    expect([1000, 850, 849, 700, 699, 550, 549, 400, 399, 0].map(gradeOf).join('')).toBe('SSAABBCCDD');
    expect(scoreGame(finished({ endReason: 'trust', budget: 3000 }, 0))).toMatchObject({ score: 800, grade: 'F' });
  });

  it('a tie goes to the Ministry, and a fallen government gets half (FR-12)', () => {
    const score = (...args: Parameters<typeof finished>) => scoreVersus({ game: finished(...args), virusPoints: 0 });
    expect(score({ trust: 100 }, 500)).toEqual({ ministry: 500, virus: 500, winner: 'ministry' });
    expect(score({ trust: 99.5 }, 500)).toEqual({ ministry: 499, virus: 501, winner: 'virus' });
    expect(score({ endReason: 'trust', budget: 3000 }, 0)).toEqual({ ministry: 400, virus: 600, winner: 'virus' });
  });
});

describe('Rules of the Virus, exactly (FR-12)', () => {
  const versus = () => createVersus({ disease: getPathogen('covid19'), originCityId: 'skopje', difficulty: 'normal', seed: 5 });

  it('gets 1 point a day and 1 for every 500 new infections, at most 8', () => {
    const v = versus();
    for (let day = 0; day < 120; day++) {
      const before = v.virusPoints;
      stepVersus(v);
      const today = v.game.world.history.newInfections.at(-1)!;
      expect(v.virusPoints - before).toBe(Math.min(8, 1 + Math.floor(today / 500)));
    }
    expect(Math.max(...v.game.world.history.newInfections)).toBeGreaterThan(4000);
  });

  it('can pay with exactly enough points, and infects only people who are there', () => {
    const v = versus();
    const [city, other] = v.game.world.cities.filter((c) => c.id !== 'skopje');
    v.virusPoints = VIRUS_RULES.outbreakCost;
    Object.assign(city, { S: 10, R: city.population - 10 });
    expect(applyVersusAction(v, { side: 'virus', type: 'outbreak', cityId: city.id })).toMatchObject({ ok: true, events: [{ value: 10 }] });
    expect([city.S, city.I, city.cumulativeInfected, city.firstCaseDay, v.virusPoints]).toEqual([0, 10, 10, 0, 0]);

    v.virusPoints = VIRUS_RULES.outbreakCost;
    Object.assign(other, { S: 0, R: other.population });
    applyVersusAction(v, { side: 'virus', type: 'outbreak', cityId: other.id });
    expect([other.I, other.firstCaseDay]).toEqual([0, null]);
  });

  it('can mutate from day 20 with exactly 40 points', () => {
    const v = versus();
    while (v.game.world.day < 19) stepVersus(v);
    v.virusPoints = VIRUS_RULES.mutationCost;
    expect(applyVersusAction(v, { side: 'virus', type: 'mutate', kind: 'contagious' })).toEqual({ ok: false, reason: 'too_early' });
    stepVersus(v);
    v.virusPoints = VIRUS_RULES.mutationCost;
    const { r0 } = v.game.world.disease;
    expect(applyVersusAction(v, { side: 'virus', type: 'mutate', kind: 'contagious' })).toMatchObject({ ok: true, events: [{ day: 20, variant: 'contagious', value: 1 }] });
    expect(v.game.world.disease.r0).toBeCloseTo(r0 * 1.3);
    expect(v.virusPoints).toBe(0);
    expect(v.game.log.at(-1)).toMatchObject({ type: 'mutation' });
  });

  it('an escape variant says how many people lost their protection, the others do not', () => {
    const v = versus();
    while (v.game.world.day < 80) {
      if (v.game.world.day === VACCINE_DAY) v.game.active.vaccination = true;
      stepVersus(v);
    }
    v.virusPoints = 1000;
    const mutate = (kind: 'escape' | 'deadly') => {
      const result = applyVersusAction(v, { side: 'virus', type: 'mutate', kind });
      return result.ok ? result.events[0] : null;
    };
    const vaccinated = nationalTotals(v.game.world).V;
    const sickest = [...v.game.world.cities].sort((a, b) => b.I - a.I)[0].id;
    const escape = mutate('escape')!;
    expect(escape.count! / vaccinated).toBeCloseTo(0.5, 1);
    expect(escape.cityId).toBe(sickest);
    expect(nationalTotals(v.game.world).V).toBe(vaccinated - escape.count!);
    expect(mutate('deadly')).toEqual({ day: 80, type: 'mutation', cityId: sickest, variant: 'deadly', value: 2 });
  });
});

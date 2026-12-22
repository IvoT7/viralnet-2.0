import { newInfectionsFromOneCase, runEnsemble, transmissionRate } from '@viralnet/engine';
import { decodeShared, encodeShared } from '../lab/share-link';
import {
  comparisonScenario,
  type ComparisonInput,
  COVID,
  type CovidWeek,
  deathsPerWeek,
  r0FromRt,
  reportedPerWeek,
  suggestedImmuneShare,
  toShared,
} from './covid-model';

const input = (overrides: Partial<ComparisonInput> = {}): ComparisonInput => ({
  firstWeekCases: 900,
  r0: 1.7,
  reportedShare: 0.25,
  immuneShare: 0,
  ifr: COVID.ifr,
  population: 1_836_713,
  weeks: 12,
  ...overrides,
});

const perCase = (r0: number, immune = 0) =>
  newInfectionsFromOneCase(transmissionRate(r0, COVID.infectiousDays) * (1 - immune), COVID, 7).reduce((a, b) => a + b, 0);

describe('simulation against reality', () => {
  it('starts with enough infected people to match the first real week', () => {
    const config = comparisonScenario(input());
    expect(config.days).toBe(84);
    expect(config.disease).toEqual({ ...COVID, r0: 1.7 });
    expect(config.initialImmune).toBeUndefined();
    // Expected reported cases in week 1 = infected × new infections per case × reported share ≈ 900.
    expect(config.initialInfected * perCase(1.7) * 0.25).toBeGreaterThan(890);
    expect(config.initialInfected * perCase(1.7) * 0.25).toBeLessThan(910);
  });

  it('puts people who are already immune in R and still matches the first week', () => {
    const config = comparisonScenario(input({ r0: 5, immuneShare: 0.4, ifr: 0.01 }));
    expect(config.initialImmune).toBe(Math.round(1_836_713 * 0.4));
    expect(config.disease.ifr).toBe(0.01);
    // Only 60% can be infected, so each case infects fewer people and more cases are needed at the start.
    expect(config.initialInfected * perCase(5, 0.4) * 0.25).toBeGreaterThan(890);
    expect(config.initialInfected * perCase(5, 0.4) * 0.25).toBeLessThan(910);
  });

  it('turns Rt into R0 when part of the people were already immune', () => {
    expect(r0FromRt(1.5, 0)).toBe(1.5);
    expect(r0FromRt(1.5, 0.5)).toBeCloseTo(3, 9);
  });

  it('suggests an immune share from the cases reported before the wave', () => {
    const weeks: CovidWeek[] = [
      { week: '2020-03-01', cases: 10_000, deaths: 10 },
      { week: '2020-03-08', cases: 15_000, deaths: 20 },
      { week: '2020-03-15', cases: 50_000, deaths: 30 },
    ];
    const s = suggestedImmuneShare(weeks, '2020-03-15', 0.25, 1_000_000);
    expect(s.casesBefore).toBe(25_000);
    expect(s.share).toBeCloseTo(0.1, 9);
    expect(suggestedImmuneShare(weeks, '2020-03-15', 0.01, 1_000_000).share).toBe(0.9);
  });

  it('turns simulated infections into reported cases and deaths per week', () => {
    const config = comparisonScenario(input({ firstWeekCases: 500, reportedShare: 0.5, population: 1_000_000, weeks: 6 }));
    const result = runEnsemble(config, { runs: 5 });
    const reported = reportedPerWeek(result, 0.5);
    expect(reported.median).toHaveLength(6);
    expect(reported.median[0]).toBeGreaterThan(350);
    expect(reported.median[0]).toBeLessThan(650);
    expect(reported.low[3]).toBeLessThanOrEqual(reported.high[3]);

    const deaths = deathsPerWeek(result);
    expect(deaths.median).toHaveLength(6);
    expect(deaths.median.every((d) => d >= 0)).toBe(true);
    deaths.low.forEach((low, week) => expect(low).toBeLessThanOrEqual(deaths.high[week]));

    // With one run, the weekly deaths add up exactly to that run's running total.
    const single = runEnsemble({ ...config, days: 140 }, { runs: 1 });
    const weekly = deathsPerWeek(single).median;
    expect(weekly).toHaveLength(20);
    expect(weekly.reduce((a, b) => a + b, 0)).toBe(single.median.D[140]);
    expect(single.median.D[140]).toBeGreaterThan(0);
  });

  it('opens in the Lab through a share link, with the immune share', () => {
    const config = comparisonScenario(input({ r0: 1.6625, weeks: 17 }));
    const shared = decodeShared(encodeShared(toShared(config)));
    expect(shared).toMatchObject({ p: 'covid19', r0: 1.66, pop: 1_836_713, d: 119, iv: [] });
    expect(shared.i0).toBe(config.initialInfected);
    expect(shared.im).toBeUndefined();

    const later = decodeShared(encodeShared(toShared(comparisonScenario(input({ immuneShare: 0.35 })))));
    expect(later.im).toBe(35);
  });
});

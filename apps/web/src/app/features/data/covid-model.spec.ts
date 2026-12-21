import { newInfectionsFromOneCase, runEnsemble, transmissionRate } from '@viralnet/engine';
import { decodeShared, encodeShared } from '../lab/share-link';
import { comparisonScenario, COVID, reportedPerWeek, toShared } from './covid-model';

describe('simulation against reality', () => {
  it('starts with enough infected people to match the first real week', () => {
    const config = comparisonScenario(900, 1.7, 0.25, 1_836_713, 12);
    expect(config.days).toBe(84);
    expect(config.disease).toEqual({ ...COVID, r0: 1.7 });
    const perCase = newInfectionsFromOneCase(transmissionRate(1.7, COVID.infectiousDays), COVID, 7).reduce((a, b) => a + b, 0);
    // Expected reported cases in week 1 = infected × new infections per case × reported share ≈ 900.
    expect(config.initialInfected * perCase * 0.25).toBeGreaterThan(890);
    expect(config.initialInfected * perCase * 0.25).toBeLessThan(910);
  });

  it('turns simulated infections into reported cases per week', () => {
    const config = comparisonScenario(500, 1.7, 0.5, 1_000_000, 6);
    const result = runEnsemble(config, { runs: 5 });
    const reported = reportedPerWeek(result, 0.5);
    expect(reported.median).toHaveLength(6);
    expect(reported.median[0]).toBeGreaterThan(350);
    expect(reported.median[0]).toBeLessThan(650);
    expect(reported.low[3]).toBeLessThanOrEqual(reported.high[3]);
  });

  it('opens in the Lab through a share link', () => {
    const config = comparisonScenario(900, 1.6625, 0.25, 1_836_713, 17);
    const shared = decodeShared(encodeShared(toShared(config)));
    expect(shared).toMatchObject({ p: 'covid19', r0: 1.66, pop: 1_836_713, d: 119, iv: [] });
    expect(shared.i0).toBe(config.initialInfected);
  });
});

import { describe, expect, it } from 'vitest';
import {
  bestScale,
  betaFromGrowthRate,
  estimateBeta,
  fitGrowthRate,
  getPathogen,
  newInfectionsFromOneCase,
  simulate,
  sumBlocks,
  transmissionRate,
} from './index.js';

const covid = getPathogen('covid19');

describe('fitting the engine to real data', () => {
  it('finds the growth rate of a clean exponential curve', () => {
    const fit = fitGrowthRate([100, 200, 400, 800, 1600], 7);
    expect(fit.points).toBe(5);
    expect(fit.doublingDays).toBeCloseTo(7, 6);
    expect(fit.growthPerDay).toBeCloseTo(Math.LN2 / 7, 9);
    expect(fit.r2).toBeCloseTo(1, 9);
  });

  it('skips zero weeks, reports no doubling time for a falling curve, and needs two points', () => {
    const falling = fitGrowthRate([800, 0, 200, 100], 7);
    expect(falling.points).toBe(3);
    expect(falling.growthPerDay).toBeLessThan(0);
    expect(falling.doublingDays).toBeNull();
    expect(() => fitGrowthRate([5, 0, 0])).toThrow(/2 positive/);
  });

  it('recovers the β of a simulated epidemic from its weekly new infections', () => {
    const run = simulate({
      population: 5_000_000,
      initialInfected: 200,
      days: 63,
      disease: covid,
      interventions: [],
      seed: 3,
    });
    // Skip the first two weeks: the epidemic needs a little time to settle into steady growth.
    const weekly = sumBlocks(run.series.newInfections.slice(1), 7).slice(2, 8);
    const estimate = estimateBeta(weekly, covid);
    const trueBeta = transmissionRate(covid.r0, covid.infectiousDays);
    expect(estimate.r2).toBeGreaterThan(0.99);
    expect(estimate.beta).toBeGreaterThan(trueBeta * 0.95);
    expect(estimate.beta).toBeLessThan(trueBeta * 1.05);
    expect(estimate.r0).toBeCloseTo(estimate.beta * covid.infectiousDays, 9);
  });

  it('turns zero growth into a β just high enough to replace each case', () => {
    const beta = betaFromGrowthRate(0, covid);
    // At zero growth every infectious person is replaced: β = chance per day to stop being infectious.
    expect(beta).toBeCloseTo(1 - Math.exp(-1 / covid.infectiousDays), 9);
    expect(betaFromGrowthRate(0.1, covid)).toBeGreaterThan(beta);
    expect(betaFromGrowthRate(-5, covid)).toBe(0);
  });

  it('projects new infections from one case that match the average simulation', () => {
    const beta = transmissionRate(covid.r0, covid.infectiousDays);
    const expected = newInfectionsFromOneCase(beta, covid, 28);
    let total = 0;
    const runs = 40;
    for (let seed = 1; seed <= runs; seed++) {
      const run = simulate({ population: 5_000_000, initialInfected: 1000, days: 28, disease: covid, interventions: [], seed });
      total += run.series.newInfections.slice(1).reduce((a, b) => a + b, 0);
    }
    const projected = expected.reduce((a, b) => a + b, 0) * 1000;
    expect(total / runs / projected).toBeGreaterThan(0.95);
    expect(total / runs / projected).toBeLessThan(1.05);
  });

  it('sums days into weeks and finds the best scale factor', () => {
    expect(sumBlocks([1, 1, 1, 1, 1, 1, 1, 2, 2], 7)).toEqual([7, 4]);
    expect(bestScale([10, 20, 30], [5, 10, 15])).toBeCloseTo(0.5, 9);
    expect(bestScale([0, 0], [1, 2])).toBe(0);
  });
});

import { rateToProbability } from './rng.js';
import type { DiseaseParams } from './types.js';

/**
 * Fitting the engine to real data (module M5, FR-15).
 *
 * Idea: at the start of a wave cases grow exponentially: cases(t) ≈ C · e^(r·t). We fit the
 * growth rate r with a straight line through ln(cases), then turn r into the β (and R0) that
 * makes the engine's own SEIR model grow at exactly that rate. A Lab simulation with the
 * estimated R0 therefore reproduces the real growth, whatever share of infections was reported.
 *
 * Later waves start when part of the population is already immune (an earlier wave or
 * vaccination). The growth then shows Rt = R0 × (share still susceptible), so with a share
 * `immuneShare` already immune, R0 = Rt / (1 − immuneShare) (and β likewise).
 */

export type DiseasePeriods = Pick<DiseaseParams, 'incubationDays' | 'infectiousDays'>;

export interface GrowthFit {
  /** How many counts were used (zero and missing counts are skipped). */
  points: number;
  /** Exponential growth rate per day (negative when cases fall). */
  growthPerDay: number;
  /** Days for cases to double, or null when they are not growing. */
  doublingDays: number | null;
  /** How well the straight line fits ln(cases): 1 = perfect. */
  r2: number;
}

export interface BetaEstimate extends GrowthFit {
  /** Daily transmission rate in the engine's model. */
  beta: number;
  /** R0 as the Lab uses it (β × infectious days), so it can be typed straight into the Lab. */
  r0: number;
  /** R at the start of the wave, what the growth shows directly: R0 × (1 − immuneShare). */
  rt: number;
  /** Share of people assumed to be immune when the wave started (0 = nobody). */
  immuneShare: number;
}

/**
 * Least-squares fit of ln(count) = a + b·t for counts taken every `stepDays` days
 * (7 for weekly data). Needs at least 2 positive counts.
 */
export function fitGrowthRate(counts: readonly number[], stepDays = 7): GrowthFit {
  if (!(stepDays > 0)) throw new Error('stepDays must be > 0');
  const xs: number[] = [];
  const ys: number[] = [];
  counts.forEach((count, i) => {
    if (Number.isFinite(count) && count > 0) {
      xs.push(i * stepDays);
      ys.push(Math.log(count));
    }
  });
  const n = xs.length;
  if (n < 2) throw new Error('need at least 2 positive counts');

  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  const slope = sxy / sxx;
  const r2 = syy === 0 ? 1 : (sxy * sxy) / (sxx * syy);
  return {
    points: n,
    growthPerDay: slope,
    doublingDays: slope > 0 ? Math.LN2 / slope : null,
    r2,
  };
}

/**
 * The β that makes the engine's daily SEIR model grow by e^r per day while almost
 * everyone is susceptible. Near the start the model is linear in (E, I):
 *
 *   E' = (1 − pE)·E + β·I        pE = chance per day to become infectious
 *   I' = pE·E + (1 − pI)·I       pI = chance per day to stop being infectious
 *
 * Its growth factor λ = e^r solves (λ − 1 + pE)(λ − 1 + pI) = β·pE, which gives β.
 */
export function betaFromGrowthRate(growthPerDay: number, disease: DiseasePeriods): number {
  const pE = rateToProbability(1 / disease.incubationDays);
  const pI = rateToProbability(1 / disease.infectiousDays);
  const lambda = Math.exp(growthPerDay);
  // Even with β = 0 cases only fall as fast as people leave E and I; anything faster means β = 0.
  if (lambda <= Math.max(1 - pE, 1 - pI)) return 0;
  return ((lambda - 1 + pE) * (lambda - 1 + pI)) / pE;
}

/** The highest immune share the estimate accepts (above it R0 = Rt / (1 − share) explodes). */
export const MAX_IMMUNE_SHARE = 0.95;

/**
 * Growth rate, β and R0 from counts taken every `stepDays` days during a growing wave,
 * when a share `immuneShare` (0 to 0.95) of people was already immune at its start.
 */
export function estimateBeta(
  counts: readonly number[],
  disease: DiseasePeriods,
  stepDays = 7,
  immuneShare = 0,
): BetaEstimate {
  if (!(immuneShare >= 0 && immuneShare <= MAX_IMMUNE_SHARE)) {
    throw new Error(`immuneShare must be between 0 and ${MAX_IMMUNE_SHARE}`);
  }
  const fit = fitGrowthRate(counts, stepDays);
  const effectiveBeta = betaFromGrowthRate(fit.growthPerDay, disease);
  const beta = effectiveBeta / (1 - immuneShare);
  return { ...fit, beta, r0: beta * disease.infectiousDays, rt: effectiveBeta * disease.infectiousDays, immuneShare };
}

/**
 * Expected new infections per day in the engine's model when it starts with one
 * infectious person and almost everyone is susceptible (the same linear model as above).
 * With people already immune, pass the effective β (β × share still susceptible).
 * Used to pick how many infected people a simulation must start with to match real data.
 */
export function newInfectionsFromOneCase(beta: number, disease: DiseasePeriods, days: number): number[] {
  const pE = rateToProbability(1 / disease.incubationDays);
  const pI = rateToProbability(1 / disease.infectiousDays);
  let e = 0;
  let i = 1;
  const out: number[] = [];
  for (let day = 1; day <= days; day++) {
    const infected = beta * i;
    const nextE = e + infected - pE * e;
    const nextI = i + pE * e - pI * i;
    e = nextE;
    i = nextI;
    out.push(infected);
  }
  return out;
}

/** Sums `values` in blocks of `size` (e.g. daily → weekly). A shorter last block is kept. */
export function sumBlocks(values: readonly number[], size = 7): number[] {
  if (!(size >= 1)) throw new Error('size must be >= 1');
  const out: number[] = [];
  for (let start = 0; start < values.length; start += size) {
    let total = 0;
    for (let k = start; k < Math.min(values.length, start + size); k++) total += values[k];
    out.push(total);
  }
  return out;
}

/** The factor k that makes k·model closest to observed (least squares). 0 when the model is all zeros. */
export function bestScale(model: readonly number[], observed: readonly number[]): number {
  let num = 0;
  let den = 0;
  const n = Math.min(model.length, observed.length);
  for (let i = 0; i < n; i++) {
    num += model[i] * observed[i];
    den += model[i] * model[i];
  }
  return den > 0 ? num / den : 0;
}

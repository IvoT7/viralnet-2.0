import {
  type EnsembleResult,
  getPathogen,
  type LocalizedText,
  newInfectionsFromOneCase,
  type ScenarioConfig,
  sumBlocks,
  transmissionRate,
} from '@viralnet/engine';
import type { SharedScenario } from '../lab/share-link';

/** GET /api/covid/:country */
export interface CovidSeries {
  country: string;
  name: LocalizedText;
  population: number;
  source: { name: string; url: string; license: string };
  from: string;
  to: string;
  totalCases: number;
  totalDeaths: number;
  weeks: CovidWeek[];
}

/** One week of reported numbers; `week` is the Sunday it ends on. */
export interface CovidWeek {
  week: string;
  cases: number;
  deaths: number;
}

/** GET /api/covid/:country/estimate?from&to */
export interface CovidEstimate {
  country: string;
  from: string;
  to: string;
  incubationDays: number;
  infectiousDays: number;
  points: number;
  growthPerDay: number;
  doublingDays: number | null;
  r2: number;
  beta: number;
  r0: number;
}

/** The disease used for the comparison: the COVID-19 preset with the estimated R0. */
export const COVID = getPathogen('covid19');

/** Weeks shown after the growing part, so you can see where reality and the model part ways. */
export const WEEKS_AFTER = 10;

/**
 * A Lab scenario that starts like the real wave: the first week produces as many reported
 * cases as were really reported, if only `reportedShare` of infections were reported.
 */
export function comparisonScenario(
  firstWeekCases: number,
  r0: number,
  reportedShare: number,
  population: number,
  weeks: number,
): ScenarioConfig {
  const disease = { ...COVID, r0 };
  const beta = transmissionRate(r0, disease.infectiousDays);
  const perCase = newInfectionsFromOneCase(beta, disease, 7).reduce((a, b) => a + b, 0);
  const trueFirstWeek = Math.max(1, firstWeekCases) / reportedShare;
  const initialInfected = Math.min(population, Math.max(1, Math.round(trueFirstWeek / Math.max(perCase, 1e-9))));
  return { population, initialInfected, days: weeks * 7, disease, interventions: [], seed: 42 };
}

/** Simulated new infections per week × reported share: what the model says would have been reported. */
export function reportedPerWeek(result: EnsembleResult, reportedShare: number) {
  const weekly = (daily: readonly number[]) => sumBlocks(daily.slice(1), 7).map((v) => v * reportedShare);
  return {
    median: weekly(result.median.newInfections),
    low: weekly(result.low.newInfections),
    high: weekly(result.high.newInfections),
  };
}

/** The comparison scenario as a Lab share link (/lab?s=...), so it can be explored with measures. */
export function toShared(config: ScenarioConfig, runs = 50): SharedScenario {
  return {
    p: COVID.id,
    r0: Math.round(config.disease.r0 * 100) / 100,
    inc: config.disease.incubationDays,
    inf: config.disease.infectiousDays,
    ifr: Math.round(config.disease.ifr * 1000) / 10,
    pop: config.population,
    i0: Math.min(100_000, config.initialInfected),
    d: Math.max(30, Math.min(730, config.days)),
    n: runs,
    seed: config.seed ?? 42,
    iv: [],
  };
}

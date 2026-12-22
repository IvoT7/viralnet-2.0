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
  /** R at the start of the wave (what the growth shows); equals r0 when immune is not sent. */
  rt: number;
  immuneShare: number;
}

/** The disease used for the comparison: the COVID-19 preset with the estimated R0. */
export const COVID = getPathogen('covid19');

/** Weeks shown after the growing part, so you can see where reality and the model part ways. */
export const WEEKS_AFTER = 10;

/** The assumptions of the comparison: all shares are 0–1, IFR included. */
export interface ComparisonInput {
  firstWeekCases: number;
  r0: number;
  reportedShare: number;
  /** Share of people already immune when the wave started. */
  immuneShare: number;
  ifr: number;
  population: number;
  weeks: number;
}

/**
 * A Lab scenario that starts like the real wave: the first week produces as many reported
 * cases as were really reported, if only `reportedShare` of infections were reported.
 * People already immune start in R, so only the rest can be infected.
 */
export function comparisonScenario(input: ComparisonInput): ScenarioConfig {
  const { population, reportedShare, immuneShare } = input;
  const disease = { ...COVID, r0: input.r0, ifr: input.ifr };
  const initialImmune = Math.round(population * immuneShare);
  // While the wave grows, each case infects β × (share still susceptible) people per day.
  const effectiveBeta = transmissionRate(input.r0, disease.infectiousDays) * (1 - immuneShare);
  const perCase = newInfectionsFromOneCase(effectiveBeta, disease, 7).reduce((a, b) => a + b, 0);
  const trueFirstWeek = Math.max(1, input.firstWeekCases) / reportedShare;
  const initialInfected = Math.min(
    population - initialImmune,
    Math.max(1, Math.round(trueFirstWeek / Math.max(perCase, 1e-9))),
  );
  return {
    population,
    initialInfected,
    ...(initialImmune > 0 ? { initialImmune } : {}),
    days: input.weeks * 7,
    disease,
    interventions: [],
    seed: 42,
  };
}

/** R0 for a wave whose growth showed `rt`, when a share `immuneShare` was already immune. */
export function r0FromRt(rt: number, immuneShare: number): number {
  return rt / (1 - immuneShare);
}

/**
 * A first guess for "already immune" at the start of a wave: everyone infected before it,
 * if only `reportedShare` of infections were reported (cases before ÷ share ÷ population).
 * Vaccinated people are not counted (the data has no vaccinations), so the real share was higher.
 * Capped at 90%.
 */
export function suggestedImmuneShare(
  weeks: readonly CovidWeek[],
  waveStart: string,
  reportedShare: number,
  population: number,
): { casesBefore: number; share: number } {
  const casesBefore = weeks.filter((w) => w.week < waveStart).reduce((sum, w) => sum + w.cases, 0);
  const share = Math.min(0.9, casesBefore / Math.max(reportedShare, 1e-9) / population);
  return { casesBefore, share };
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

/** Simulated deaths per week (deaths are compared as reported: the model counts every death). */
export function deathsPerWeek(result: EnsembleResult) {
  const weekly = (daily: readonly number[]) => sumBlocks(daily.slice(1), 7);
  return {
    median: weekly(result.median.newDeaths),
    low: weekly(result.low.newDeaths),
    high: weekly(result.high.newDeaths),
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
    ...(config.initialImmune ? { im: Math.round((config.initialImmune / config.population) * 1000) / 10 } : {}),
    d: Math.max(30, Math.min(730, config.days)),
    n: runs,
    seed: config.seed ?? 42,
    iv: [],
  };
}

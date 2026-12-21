/** Text in both UI languages. */
export interface LocalizedText {
  mk: string;
  en: string;
}

/** Everything the SEIR model needs to know about a disease. */
export interface DiseaseParams {
  /** Basic reproduction number: people infected by one case in a fully susceptible population. */
  r0: number;
  /** Average days from infection until a person becomes infectious (E -> I). */
  incubationDays: number;
  /** Average days a person stays infectious (I -> R or D). */
  infectiousDays: number;
  /** Infection fatality ratio (0..1). */
  ifr: number;
}

export interface Pathogen extends DiseaseParams {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
}

export type InterventionType = 'masks' | 'distancing' | 'schools' | 'lockdown' | 'vaccination';

/** A measure that is active from startDay to endDay (inclusive). */
export interface Intervention {
  id: string;
  type: InterventionType;
  startDay: number;
  endDay: number;
}

export interface ScenarioConfig {
  population: number;
  initialInfected: number;
  /**
   * People who are already immune on day 0 (an earlier wave or vaccination). They start
   * in R and can't be infected. Default 0 (everyone except the infected is susceptible).
   */
  initialImmune?: number;
  days: number;
  disease: DiseaseParams;
  interventions: Intervention[];
  seed?: number;
}

/** Daily values of every compartment. Index 0 is the starting day. */
export interface SeriesSet {
  S: number[];
  E: number[];
  I: number[];
  R: number[];
  D: number[];
  /** Cumulative people protected by vaccination (counted inside R). */
  V: number[];
  /** New infections on that day (S -> E). */
  newInfections: number[];
  /** Deaths on that day (I -> D). */
  newDeaths: number[];
  /** Effective reproduction number on that day. */
  rt: number[];
}

export type SeriesKey = keyof SeriesSet;

export interface SimulationSummary {
  peakInfected: number;
  peakDay: number;
  totalInfected: number;
  deaths: number;
  attackRate: number;
  vaccinated: number;
}

export interface SimulationResult {
  days: number;
  series: SeriesSet;
  summary: SimulationSummary;
}

export interface Range {
  low: number;
  median: number;
  high: number;
}

export interface EnsembleResult {
  runs: number;
  days: number;
  r0: number;
  median: SeriesSet;
  low: SeriesSet;
  high: SeriesSet;
  summary: Record<keyof SimulationSummary, Range>;
}

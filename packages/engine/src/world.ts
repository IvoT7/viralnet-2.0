import { CITIES, gravityMatrix, type City } from './cities.js';
import { transmissionRate } from './pathogens.js';
import { binomial, rateToProbability, type Rng } from './rng.js';
import type { DiseaseParams } from './types.js';

/**
 * Metapopulation model: every city runs its own SEIR-D, and cities are
 * coupled through daily travel (gravity model). This is what powers the
 * Command Center map.
 */
export interface CityState {
  id: string;
  population: number;
  S: number;
  E: number;
  I: number;
  R: number;
  D: number;
  V: number;
  cumulativeInfected: number;
  firstCaseDay: number | null;
  /** People currently needing a hospital bed. */
  hospitalized: number;
  /** Beds available for epidemic patients. */
  capacity: number;
  overloaded: boolean;
  /** Infectious people per day, for sparklines. */
  history: number[];
}

export interface NationalHistory {
  S: number[];
  E: number[];
  I: number[];
  R: number[];
  D: number[];
  V: number[];
  newInfections: number[];
}

export interface WorldOptions {
  disease: DiseaseParams;
  originCityId: string;
  initialInfected: number;
  cities?: readonly City[];
  /** Share of residents who travel to another city on a normal day. */
  baseMobility?: number;
  /** Share of infectious people who need a hospital bed. */
  hospitalizationRate?: number;
  /** Beds per 1,000 people available for epidemic patients. */
  bedsPer1000?: number;
  /** How much deadlier the disease gets for patients who cannot get a bed. */
  overloadMortality?: number;
}

export interface WorldState {
  day: number;
  disease: DiseaseParams;
  cities: CityState[];
  travel: number[][];
  baseMobility: number;
  hospitalizationRate: number;
  overloadMortality: number;
  bedsPer1000: number;
  history: NationalHistory;
}

/** What the player's policies do to the model on a given day. */
export interface StepModifiers {
  transmission: number;
  mobility: number;
  capacity: number;
  /** Share of the susceptible people who get a vaccine each day. */
  vaccinationRate: number;
  /** Share of vaccinated people the vaccine really protects (1 = all; an escape variant lowers it). */
  vaccineEfficacy: number;
}

/** Hospital beds per 1,000 people that the model gives every city by default. */
export const DEFAULT_BEDS_PER_1000 = 1.2;
/** Share of residents who travel to another city on a normal day, by default. */
export const DEFAULT_MOBILITY = 0.02;

export const NO_MODIFIERS: StepModifiers = { transmission: 1, mobility: 1, capacity: 1, vaccinationRate: 0, vaccineEfficacy: 1 };

export type WorldEvent =
  | { type: 'first_case'; cityId: string }
  | { type: 'hospitals_full'; cityId: string }
  | { type: 'hospitals_recovered'; cityId: string };

export function createWorld(options: WorldOptions): WorldState {
  const cities = options.cities ?? CITIES;
  const bedsPer1000 = options.bedsPer1000 ?? DEFAULT_BEDS_PER_1000;
  const originIndex = cities.findIndex((c) => c.id === options.originCityId);
  if (originIndex < 0) throw new Error(`Unknown city: ${options.originCityId}`);

  const states: CityState[] = cities.map((city, i) => {
    const infected = i === originIndex ? Math.min(options.initialInfected, city.population) : 0;
    return {
      id: city.id,
      population: city.population,
      S: city.population - infected,
      E: 0,
      I: infected,
      R: 0,
      D: 0,
      V: 0,
      cumulativeInfected: infected,
      firstCaseDay: infected > 0 ? 0 : null,
      hospitalized: 0,
      capacity: (city.population / 1000) * bedsPer1000,
      overloaded: false,
      history: [infected],
    };
  });

  const world: WorldState = {
    day: 0,
    disease: options.disease,
    cities: states,
    travel: gravityMatrix(cities),
    baseMobility: options.baseMobility ?? DEFAULT_MOBILITY,
    hospitalizationRate: options.hospitalizationRate ?? 0.04,
    overloadMortality: options.overloadMortality ?? 3,
    bedsPer1000,
    history: { S: [], E: [], I: [], R: [], D: [], V: [], newInfections: [] },
  };
  recordNational(world, 0);
  return world;
}

export function nationalTotals(world: WorldState) {
  const t = { S: 0, E: 0, I: 0, R: 0, D: 0, V: 0, population: 0, hospitalized: 0, capacity: 0, cumulativeInfected: 0 };
  for (const c of world.cities) {
    t.S += c.S;
    t.E += c.E;
    t.I += c.I;
    t.R += c.R;
    t.D += c.D;
    t.V += c.V;
    t.population += c.population;
    t.hospitalized += c.hospitalized;
    t.capacity += c.capacity;
    t.cumulativeInfected += c.cumulativeInfected;
  }
  return t;
}

function recordNational(world: WorldState, newInfections: number): void {
  const t = nationalTotals(world);
  const h = world.history;
  h.S.push(t.S);
  h.E.push(t.E);
  h.I.push(t.I);
  h.R.push(t.R);
  h.D.push(t.D);
  h.V.push(t.V);
  h.newInfections.push(newInfections);
}

/** Advances the whole country by one day. Mutates the world and returns what happened. */
export function stepWorld(world: WorldState, mods: StepModifiers, rng: Rng): WorldEvent[] {
  const events: WorldEvent[] = [];
  const { disease, cities, travel } = world;
  const beta = transmissionRate(disease.r0, disease.infectiousDays) * mods.transmission;
  const mobility = Math.min(0.5, world.baseMobility * mods.mobility);
  const pIncubation = rateToProbability(1 / disease.incubationDays);
  const pLeave = rateToProbability(1 / disease.infectiousDays);

  // Infectious pressure each city feels: its own cases that stay home plus visiting cases.
  const pressure = cities.map((c) => c.I * (1 - mobility));
  cities.forEach((from, j) => {
    if (from.I === 0) return;
    const travellers = from.I * mobility;
    travel[j].forEach((share, i) => {
      if (share > 0) pressure[i] += travellers * share;
    });
  });

  let newInfectionsTotal = 0;
  world.day += 1;

  cities.forEach((c, i) => {
    const alive = c.S + c.E + c.I + c.R;
    const force = alive > 0 ? (beta * pressure[i]) / alive : 0;

    const capacity = (c.population / 1000) * world.bedsPer1000 * mods.capacity;
    const hospitalized = c.I * world.hospitalizationRate;
    const overloadShare = hospitalized > capacity ? (hospitalized - capacity) / hospitalized : 0;
    const deathProbability = Math.min(1, disease.ifr * (1 + (world.overloadMortality - 1) * overloadShare));

    const newExposed = binomial(rng, c.S, rateToProbability(force));
    const newInfectious = binomial(rng, c.E, pIncubation);
    const leaving = binomial(rng, c.I, pLeave);
    const deaths = binomial(rng, leaving, deathProbability);
    const vaccinated = binomial(rng, c.S - newExposed, mods.vaccinationRate);
    // Only the people the vaccine really protects become immune; the rest can still catch it.
    // With full efficacy this draws no random number, so earlier epidemics stay exactly the same.
    const immune = binomial(rng, vaccinated, mods.vaccineEfficacy);

    c.S -= newExposed + immune;
    c.E += newExposed - newInfectious;
    c.I += newInfectious - leaving;
    c.R += leaving - deaths + immune;
    c.D += deaths;
    c.V += immune;

    if (c.cumulativeInfected === 0 && newExposed > 0) {
      c.firstCaseDay = world.day;
      events.push({ type: 'first_case', cityId: c.id });
    }
    c.cumulativeInfected += newExposed;
    newInfectionsTotal += newExposed;

    c.capacity = capacity;
    c.hospitalized = c.I * world.hospitalizationRate;
    const overloaded = c.hospitalized > c.capacity;
    if (overloaded && !c.overloaded) events.push({ type: 'hospitals_full', cityId: c.id });
    if (!overloaded && c.overloaded) events.push({ type: 'hospitals_recovered', cityId: c.id });
    c.overloaded = overloaded;
    c.history.push(c.I);
  });

  recordNational(world, newInfectionsTotal);
  return events;
}

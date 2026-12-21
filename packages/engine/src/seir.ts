import { transmissionMultiplier, vaccinationRate } from './interventions.js';
import { transmissionRate } from './pathogens.js';
import { binomial, createRng, rateToProbability, type Rng } from './rng.js';
import type { ScenarioConfig, SeriesSet, SimulationResult, SimulationSummary } from './types.js';

export function emptySeries(): SeriesSet {
  return { S: [], E: [], I: [], R: [], D: [], V: [], newInfections: [], newDeaths: [], rt: [] };
}

export function validateScenario(config: ScenarioConfig): void {
  const { population, initialInfected, days, disease } = config;
  if (!Number.isFinite(population) || population < 10) throw new Error('population must be at least 10');
  if (initialInfected < 1 || initialInfected > population) throw new Error('initialInfected must be between 1 and population');
  const immune = config.initialImmune ?? 0;
  if (!Number.isFinite(immune) || immune < 0) throw new Error('initialImmune must be 0 or more');
  if (initialInfected + immune > population) throw new Error('initialInfected + initialImmune must not be more than population');
  if (days < 1 || days > 2000) throw new Error('days must be between 1 and 2000');
  if (disease.r0 < 0) throw new Error('r0 must be >= 0');
  if (disease.incubationDays <= 0 || disease.infectiousDays <= 0) throw new Error('periods must be > 0');
  if (disease.ifr < 0 || disease.ifr > 1) throw new Error('ifr must be between 0 and 1');
}

/**
 * Stochastic SEIR-D model with daily steps.
 *
 *   S --(infection)--> E --(incubation)--> I --(recovery)--> R
 *                                           \--(death)-----> D
 *   S --(vaccination)--> R
 *
 * People in `initialImmune` (an earlier wave or vaccination) start in R.
 */
export function simulate(config: ScenarioConfig, rng: Rng = createRng(config.seed ?? 42)): SimulationResult {
  validateScenario(config);
  const { population: N, days, disease, interventions } = config;
  const beta = transmissionRate(disease.r0, disease.infectiousDays);
  const pIncubation = rateToProbability(1 / disease.incubationDays);
  const pLeave = rateToProbability(1 / disease.infectiousDays);

  const immune = Math.floor(config.initialImmune ?? 0);
  let S = N - config.initialInfected - immune;
  let E = 0;
  let I = config.initialInfected;
  let R = immune;
  let D = 0;
  let V = 0;

  const s = emptySeries();
  const record = (newInf: number, newDeaths: number, rt: number) => {
    s.S.push(S);
    s.E.push(E);
    s.I.push(I);
    s.R.push(R);
    s.D.push(D);
    s.V.push(V);
    s.newInfections.push(newInf);
    s.newDeaths.push(newDeaths);
    s.rt.push(rt);
  };
  record(0, 0, disease.r0 * transmissionMultiplier(interventions, 0) * (S / N));

  let totalInfected = config.initialInfected;

  for (let day = 1; day <= days; day++) {
    const alive = S + E + I + R;
    const m = transmissionMultiplier(interventions, day);
    const force = alive > 0 ? (beta * m * I) / alive : 0;

    const newExposed = binomial(rng, S, rateToProbability(force));
    const newInfectious = binomial(rng, E, pIncubation);
    const leaving = binomial(rng, I, pLeave);
    const deaths = binomial(rng, leaving, disease.ifr);
    const vaccinated = binomial(rng, S - newExposed, vaccinationRate(interventions, day));

    S -= newExposed + vaccinated;
    E += newExposed - newInfectious;
    I += newInfectious - leaving;
    R += leaving - deaths + vaccinated;
    D += deaths;
    V += vaccinated;
    totalInfected += newExposed;

    const aliveAfter = S + E + I + R;
    record(newExposed, deaths, aliveAfter > 0 ? disease.r0 * m * (S / aliveAfter) : 0);
  }

  return { days, series: s, summary: summarize(s, N, totalInfected) };
}

function summarize(s: SeriesSet, population: number, totalInfected: number): SimulationSummary {
  let peakInfected = 0;
  let peakDay = 0;
  s.I.forEach((value, day) => {
    if (value > peakInfected) {
      peakInfected = value;
      peakDay = day;
    }
  });
  const last = s.D.length - 1;
  return {
    peakInfected,
    peakDay,
    totalInfected,
    deaths: s.D[last],
    attackRate: totalInfected / population,
    vaccinated: s.V[last],
  };
}

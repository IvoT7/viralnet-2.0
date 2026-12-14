import type { Intervention, InterventionType } from './types.js';

export interface InterventionEffect {
  /** Multiplier on transmission while active (1 = no effect). */
  transmission: number;
  /** Share of susceptible people vaccinated per day while active. */
  vaccinationRate: number;
}

export const INTERVENTION_EFFECTS: Record<InterventionType, InterventionEffect> = {
  masks: { transmission: 0.8, vaccinationRate: 0 },
  distancing: { transmission: 0.75, vaccinationRate: 0 },
  schools: { transmission: 0.85, vaccinationRate: 0 },
  lockdown: { transmission: 0.45, vaccinationRate: 0 },
  vaccination: { transmission: 1, vaccinationRate: 0.006 },
};

export const INTERVENTION_TYPES = Object.keys(INTERVENTION_EFFECTS) as InterventionType[];

export function isActive(intervention: Intervention, day: number): boolean {
  return day >= intervention.startDay && day <= intervention.endDay;
}

/** Combined multiplier on transmission for a given day (effects multiply). */
export function transmissionMultiplier(interventions: readonly Intervention[], day: number): number {
  let m = 1;
  for (const iv of interventions) {
    if (isActive(iv, day)) m *= INTERVENTION_EFFECTS[iv.type].transmission;
  }
  return m;
}

/** Combined daily vaccination rate for a given day. */
export function vaccinationRate(interventions: readonly Intervention[], day: number): number {
  let notVaccinated = 1;
  for (const iv of interventions) {
    if (isActive(iv, day)) notVaccinated *= 1 - INTERVENTION_EFFECTS[iv.type].vaccinationRate;
  }
  return 1 - notVaccinated;
}

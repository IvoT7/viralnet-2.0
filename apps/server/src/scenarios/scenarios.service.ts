import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  INTERVENTION_TYPES,
  PATHOGENS,
  runEnsemble,
  type InterventionType,
  type ScenarioConfig,
  validateScenario,
} from '@viralnet/engine';
import { randomUUID } from 'node:crypto';
import { SCENARIO_STORE, type ScenarioStore, type StoredRun, type StoredScenario } from './scenario.store.js';

export type { StoredRun, StoredScenario } from './scenario.store.js';

/**
 * Scenario rules: validation, share codes and server-side runs.
 * Storage is behind ScenarioStore (PostgreSQL via Prisma, or in memory), so the
 * public methods below stay the same contract as in Phase 0, now async.
 */
@Injectable()
export class ScenariosService {
  constructor(@Inject(SCENARIO_STORE) private readonly store: ScenarioStore) {}

  /** "postgres" or "memory", shown by /api/health. */
  get storage(): ScenarioStore['kind'] {
    return this.store.kind;
  }

  list(): Promise<StoredScenario[]> {
    return this.store.list();
  }

  async get(id: string): Promise<StoredScenario> {
    const found = await this.store.find(id);
    if (!found) throw new NotFoundException(`Scenario "${id}" not found`);
    return found;
  }

  async create(body: unknown): Promise<StoredScenario> {
    const { name, pathogen, config } = parseCreateBody(body);
    return this.store.insert({ name, pathogen, config, shareCode: randomUUID().slice(0, 8) });
  }

  async remove(id: string): Promise<void> {
    const scenario = await this.get(id);
    await this.store.delete(scenario.id);
  }

  /**
   * Runs the scenario on the server with the shared engine, saves the summary to the
   * run history (`simulation_runs`) and returns it.
   */
  async run(id: string, runs = 50) {
    const scenario = await this.get(id);
    const safeRuns = Math.max(1, Math.min(200, Math.round(runs) || 50));
    const result = runEnsemble(scenario.config, { runs: safeRuns });
    const saved = await this.store.insertRun(scenario.id, result.runs, result.summary);
    return { id: saved.id, scenarioId: scenario.id, runs: result.runs, days: result.days, summary: result.summary };
  }

  /** Earlier server runs of a scenario (id or share code), newest first. */
  async runs(id: string): Promise<StoredRun[]> {
    const scenario = await this.get(id);
    return this.store.listRuns(scenario.id);
  }
}

function num(value: unknown, field: string): number {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new BadRequestException(`"${field}" must be a number`);
  return n;
}

export function parseCreateBody(body: unknown): { name: string; pathogen: string | null; config: ScenarioConfig } {
  if (!body || typeof body !== 'object') throw new BadRequestException('Body must be a JSON object');
  const b = body as Record<string, unknown>;
  const name = typeof b['name'] === 'string' ? b['name'].trim() : '';
  if (name.length < 1 || name.length > 80) throw new BadRequestException('"name" must be 1-80 characters');

  const pathogen = b['pathogen'] === undefined || b['pathogen'] === null ? null : String(b['pathogen']);
  if (pathogen !== null && !PATHOGENS.some((p) => p.id === pathogen)) {
    throw new BadRequestException(`"pathogen" must be one of ${PATHOGENS.map((p) => p.id).join(', ')}`);
  }

  const c = (b['config'] ?? {}) as Record<string, unknown>;
  const d = (c['disease'] ?? {}) as Record<string, unknown>;
  const rawInterventions = Array.isArray(c['interventions']) ? c['interventions'] : [];

  const config: ScenarioConfig = {
    population: num(c['population'], 'config.population'),
    initialInfected: num(c['initialInfected'], 'config.initialInfected'),
    days: num(c['days'], 'config.days'),
    seed: c['seed'] === undefined ? 42 : num(c['seed'], 'config.seed'),
    disease: {
      r0: num(d['r0'], 'config.disease.r0'),
      incubationDays: num(d['incubationDays'], 'config.disease.incubationDays'),
      infectiousDays: num(d['infectiousDays'], 'config.disease.infectiousDays'),
      ifr: num(d['ifr'], 'config.disease.ifr'),
    },
    interventions: rawInterventions.map((raw, i) => {
      const iv = (raw ?? {}) as Record<string, unknown>;
      const type = iv['type'] as InterventionType;
      if (!INTERVENTION_TYPES.includes(type)) {
        throw new BadRequestException(`config.interventions[${i}].type must be one of ${INTERVENTION_TYPES.join(', ')}`);
      }
      const startDay = num(iv['startDay'], `config.interventions[${i}].startDay`);
      const endDay = num(iv['endDay'], `config.interventions[${i}].endDay`);
      if (endDay < startDay) throw new BadRequestException(`config.interventions[${i}] ends before it starts`);
      return { id: `${type}-${i}`, type, startDay, endDay };
    }),
  };

  try {
    validateScenario(config);
  } catch (error) {
    throw new BadRequestException(error instanceof Error ? error.message : 'Invalid scenario');
  }
  return { name, pathogen, config };
}

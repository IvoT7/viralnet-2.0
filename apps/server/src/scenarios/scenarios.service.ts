import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  INTERVENTION_TYPES,
  runEnsemble,
  type InterventionType,
  type ScenarioConfig,
  validateScenario,
} from '@viralnet/engine';
import { randomUUID } from 'node:crypto';

export interface StoredScenario {
  id: string;
  name: string;
  shareCode: string;
  config: ScenarioConfig;
  createdAt: string;
}

/**
 * In-memory scenario store (Phase 0). The public methods are the contract
 * the PostgreSQL version must keep in Phase 1.
 */
@Injectable()
export class ScenariosService {
  private readonly scenarios = new Map<string, StoredScenario>();

  list(): StoredScenario[] {
    return [...this.scenarios.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  get(id: string): StoredScenario {
    const found = this.scenarios.get(id) ?? this.list().find((s) => s.shareCode === id);
    if (!found) throw new NotFoundException(`Scenario "${id}" not found`);
    return found;
  }

  create(body: unknown): StoredScenario {
    const { name, config } = parseCreateBody(body);
    const scenario: StoredScenario = {
      id: randomUUID(),
      name,
      shareCode: randomUUID().slice(0, 8),
      config,
      createdAt: new Date().toISOString(),
    };
    this.scenarios.set(scenario.id, scenario);
    return scenario;
  }

  remove(id: string): void {
    const scenario = this.get(id);
    this.scenarios.delete(scenario.id);
  }

  /** Runs the scenario on the server with the shared engine and returns the summary. */
  run(id: string, runs = 50) {
    const scenario = this.get(id);
    const safeRuns = Math.max(1, Math.min(200, Math.round(runs) || 50));
    const result = runEnsemble(scenario.config, { runs: safeRuns });
    return { scenarioId: scenario.id, runs: result.runs, days: result.days, summary: result.summary };
  }
}

function num(value: unknown, field: string): number {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new BadRequestException(`"${field}" must be a number`);
  return n;
}

export function parseCreateBody(body: unknown): { name: string; config: ScenarioConfig } {
  if (!body || typeof body !== 'object') throw new BadRequestException('Body must be a JSON object');
  const b = body as Record<string, unknown>;
  const name = typeof b['name'] === 'string' ? b['name'].trim() : '';
  if (name.length < 1 || name.length > 80) throw new BadRequestException('"name" must be 1-80 characters');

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
  return { name, config };
}

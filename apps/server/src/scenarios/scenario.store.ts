import type { ScenarioConfig } from '@viralnet/engine';
import { randomUUID } from 'node:crypto';

export interface StoredScenario {
  id: string;
  name: string;
  shareCode: string;
  /** Engine preset the scenario started from (e.g. "covid19"), or null. */
  pathogen: string | null;
  /** The user who saved it, or null for a guest. */
  ownerId: string | null;
  config: ScenarioConfig;
  createdAt: string;
}

export interface NewScenario {
  name: string;
  shareCode: string;
  pathogen: string | null;
  ownerId: string | null;
  config: ScenarioConfig;
}

/** One server-side run of a scenario (table `simulation_runs`): history for the profile (FR-02). */
export interface StoredRun {
  id: string;
  scenarioId: string;
  runs: number;
  /** The ensemble summary (peak, deaths, attack rate… with low/median/high). */
  results: unknown;
  createdAt: string;
}

/**
 * Where scenarios are kept. ScenariosService only talks to this interface, so the
 * same service works with PostgreSQL (when DATABASE_URL is set) or in memory
 * (tests, quick local runs without Docker).
 */
export interface ScenarioStore {
  readonly kind: 'postgres' | 'memory';
  /** Newest first. */
  list(): Promise<StoredScenario[]>;
  /** One user's scenarios, newest first. */
  listByOwner(ownerId: string): Promise<StoredScenario[]>;
  /** Finds by id or by share code; null when there is no such scenario. */
  find(idOrShareCode: string): Promise<StoredScenario | null>;
  insert(data: NewScenario): Promise<StoredScenario>;
  delete(id: string): Promise<void>;
  /** Saves a run result; removed together with its scenario. */
  insertRun(scenarioId: string, runs: number, results: unknown): Promise<StoredRun>;
  /** Runs of one scenario, newest first. */
  listRuns(scenarioId: string): Promise<StoredRun[]>;
}

/** Nest injection token for the active ScenarioStore. */
export const SCENARIO_STORE = Symbol('SCENARIO_STORE');

export class InMemoryScenarioStore implements ScenarioStore {
  readonly kind = 'memory' as const;
  private readonly scenarios = new Map<string, StoredScenario>();
  private readonly runs: StoredRun[] = [];

  async list(): Promise<StoredScenario[]> {
    return [...this.scenarios.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listByOwner(ownerId: string): Promise<StoredScenario[]> {
    return (await this.list()).filter((s) => s.ownerId === ownerId);
  }

  async find(idOrShareCode: string): Promise<StoredScenario | null> {
    return (
      this.scenarios.get(idOrShareCode) ??
      [...this.scenarios.values()].find((s) => s.shareCode === idOrShareCode) ??
      null
    );
  }

  async insert(data: NewScenario): Promise<StoredScenario> {
    const scenario: StoredScenario = { id: randomUUID(), ...data, createdAt: new Date().toISOString() };
    this.scenarios.set(scenario.id, scenario);
    return scenario;
  }

  async delete(id: string): Promise<void> {
    this.scenarios.delete(id);
    for (let i = this.runs.length - 1; i >= 0; i--) if (this.runs[i].scenarioId === id) this.runs.splice(i, 1);
  }

  async insertRun(scenarioId: string, runs: number, results: unknown): Promise<StoredRun> {
    const run: StoredRun = { id: randomUUID(), scenarioId, runs, results, createdAt: new Date().toISOString() };
    this.runs.push(run);
    return run;
  }

  async listRuns(scenarioId: string): Promise<StoredRun[]> {
    return this.runs.filter((r) => r.scenarioId === scenarioId).reverse();
  }
}

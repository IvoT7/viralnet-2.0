import type { ScenarioConfig } from '@viralnet/engine';
import { randomUUID } from 'node:crypto';

export interface StoredScenario {
  id: string;
  name: string;
  shareCode: string;
  config: ScenarioConfig;
  createdAt: string;
}

export interface NewScenario {
  name: string;
  shareCode: string;
  config: ScenarioConfig;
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
  /** Finds by id or by share code; null when there is no such scenario. */
  find(idOrShareCode: string): Promise<StoredScenario | null>;
  insert(data: NewScenario): Promise<StoredScenario>;
  delete(id: string): Promise<void>;
}

/** Nest injection token for the active ScenarioStore. */
export const SCENARIO_STORE = Symbol('SCENARIO_STORE');

export class InMemoryScenarioStore implements ScenarioStore {
  readonly kind = 'memory' as const;
  private readonly scenarios = new Map<string, StoredScenario>();

  async list(): Promise<StoredScenario[]> {
    return [...this.scenarios.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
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
  }
}

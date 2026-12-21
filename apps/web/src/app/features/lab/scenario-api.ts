import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { EnsembleResult, ScenarioConfig } from '@viralnet/engine';
import type { Observable } from 'rxjs';
import { API_URL } from '../../core/api/api-url';

/** A scenario as the API returns it (see apps/server/src/scenarios). */
export interface SavedScenario {
  id: string;
  name: string;
  shareCode: string;
  pathogen: string | null;
  config: ScenarioConfig;
  createdAt: string;
}

/** A run of a saved scenario on the server, kept in table `simulation_runs`. */
export interface ServerRun {
  id: string;
  scenarioId: string;
  runs: number;
  days: number;
  summary: EnsembleResult['summary'];
}

/** HTTP calls for /api/scenarios. */
@Injectable({ providedIn: 'root' })
export class ScenarioApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_URL);

  /** False when no API is configured (the Netlify demo until the server is hosted). */
  readonly enabled = this.baseUrl !== '';

  save(name: string, pathogen: string | null, config: ScenarioConfig): Observable<SavedScenario> {
    return this.http.post<SavedScenario>(`${this.baseUrl}/scenarios`, { name, pathogen, config });
  }

  /** The logged-in user's scenarios (needs the token, added by authInterceptor). */
  mine(): Observable<SavedScenario[]> {
    return this.http.get<SavedScenario[]>(`${this.baseUrl}/scenarios/mine`);
  }

  /** By id or by share code. */
  get(idOrShareCode: string): Observable<SavedScenario> {
    return this.http.get<SavedScenario>(`${this.baseUrl}/scenarios/${encodeURIComponent(idOrShareCode)}`);
  }

  /** Runs a saved scenario on the server with the same engine and saves the result (simulation_runs). */
  run(id: string, runs: number): Observable<ServerRun> {
    return this.http.post<ServerRun>(`${this.baseUrl}/scenarios/${encodeURIComponent(id)}/run`, null, {
      params: { runs },
    });
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/scenarios/${encodeURIComponent(id)}`);
  }
}

/** True when two ensemble summaries agree (to rounding): the browser and the server ran the same epidemic. */
export function sameSummary(a: EnsembleResult['summary'], b: EnsembleResult['summary']): boolean {
  return (Object.keys(a) as (keyof EnsembleResult['summary'])[]).every((key) =>
    (['low', 'median', 'high'] as const).every((q) => Math.abs(a[key][q] - b[key][q]) <= 1e-6 * Math.max(1, Math.abs(a[key][q]))),
  );
}

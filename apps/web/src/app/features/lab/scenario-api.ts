import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { ScenarioConfig } from '@viralnet/engine';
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

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/scenarios/${encodeURIComponent(id)}`);
  }
}

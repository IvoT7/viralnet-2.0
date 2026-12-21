import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { runEnsemble, type ScenarioConfig } from '@viralnet/engine';
import { API_URL } from '../../core/api/api-url';
import { sameSummary, ScenarioApi, type SavedScenario } from './scenario-api';

const config: ScenarioConfig = {
  population: 100000,
  initialInfected: 10,
  days: 120,
  seed: 1,
  disease: { r0: 2.5, incubationDays: 5, infectiousDays: 7, ifr: 0.005 },
  interventions: [],
};

function setup(apiUrl: string) {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), { provide: API_URL, useValue: apiUrl }],
  });
  return { api: TestBed.inject(ScenarioApi), http: TestBed.inject(HttpTestingController) };
}

describe('ScenarioApi', () => {
  it('posts the scenario and returns what the server saved', () => {
    const { api, http } = setup('http://api.test/api');
    let saved: SavedScenario | undefined;
    api.save('Test', 'covid19', config).subscribe((s) => (saved = s));

    const req = http.expectOne('http://api.test/api/scenarios');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ name: 'Test', pathogen: 'covid19', config });
    req.flush({ id: 'id-1', name: 'Test', shareCode: 'abc12345', pathogen: 'covid19', config, createdAt: 'now' });

    expect(saved?.shareCode).toBe('abc12345');
    http.verify();
  });

  it('loads by share code and deletes by id', () => {
    const { api, http } = setup('http://api.test/api');
    api.get('abc12345').subscribe();
    http.expectOne({ method: 'GET', url: 'http://api.test/api/scenarios/abc12345' }).flush({});
    api.remove('id-1').subscribe();
    http.expectOne({ method: 'DELETE', url: 'http://api.test/api/scenarios/id-1' }).flush(null);
    http.verify();
  });

  it('is disabled when no API URL is configured (Netlify demo)', () => {
    expect(setup('').api.enabled).toBe(false);
  });

  it('runs a saved scenario on the server', () => {
    const { api, http } = setup('http://api.test/api');
    api.run('id-1', 40).subscribe();
    const req = http.expectOne((r) => r.url === 'http://api.test/api/scenarios/id-1/run');
    expect(req.request.method).toBe('POST');
    expect(req.request.params.get('runs')).toBe('40');
    req.flush({});
    http.verify();
  });

  it('knows when the browser and the server ran the same epidemic', () => {
    const a = runEnsemble(config, { runs: 5 }).summary;
    const b = runEnsemble(config, { runs: 5 }).summary;
    const other = runEnsemble({ ...config, seed: 2 }, { runs: 5 }).summary;
    expect(sameSummary(a, b)).toBe(true);
    expect(sameSummary(a, other)).toBe(false);
  });
});

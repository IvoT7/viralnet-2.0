import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_URL } from '../../core/api/api-url';
import { type GameSubmission, LeaderboardApi } from './leaderboard-api';

function setup(apiUrl: string) {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), { provide: API_URL, useValue: apiUrl }],
  });
  return { api: TestBed.inject(LeaderboardApi), http: TestBed.inject(HttpTestingController) };
}

describe('LeaderboardApi', () => {
  it('sends the setup and the moves, never a score', () => {
    const { api, http } = setup('http://api.test/api');
    const game: GameSubmission = {
      pathogenId: 'covid19',
      originCityId: 'skopje',
      difficulty: 'normal',
      seed: 5,
      moves: [{ day: 0, policyId: 'masks' }],
    };
    api.submit(game).subscribe();
    const req = http.expectOne({ method: 'POST', url: 'http://api.test/api/leaderboard' });
    expect(req.request.body).toEqual(game);
    expect(req.request.body).not.toHaveProperty('score');
    req.flush({});
    http.verify();
  });

  it('builds the list URL and is disabled without an API', () => {
    expect(setup('http://api.test/api').api.url('hard', 10)).toBe('http://api.test/api/leaderboard?difficulty=hard&limit=10');
    TestBed.resetTestingModule();
    expect(setup('').api.enabled).toBe(false);
  });
});

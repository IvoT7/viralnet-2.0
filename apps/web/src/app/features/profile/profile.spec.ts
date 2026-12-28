import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../core/api/api-url';
import { Auth } from '../../core/auth/auth';
import { I18n } from '../../core/i18n/i18n';
import { Profile } from './profile';

const API = 'http://api.test/api';
const summary = (median: number) => ({ low: median, median, high: median });

function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: API_URL, useValue: API },
      {
        provide: Auth,
        useValue: {
          user: signal({ id: 'me', email: 'me@viralnet.test', displayName: 'Konstantin', role: 'user', createdAt: '2026-12-01' }),
          isAdmin: signal(false),
          logout: () => undefined,
        },
      },
    ],
  });
  TestBed.inject(I18n).set('en');
  const fixture = TestBed.createComponent(Profile);
  return { fixture, http: TestBed.inject(HttpTestingController), el: fixture.nativeElement as HTMLElement };
}

async function settle(fixture: ReturnType<typeof setup>['fixture']) {
  for (let i = 0; i < 3; i++) {
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));
  }
  fixture.detectChanges();
}

describe('Profile page (/profile)', () => {
  it('shows your games and loads a scenario’s server runs only when it is opened', async () => {
    const { fixture, http, el } = setup();
    await settle(fixture);
    http.expectOne(`${API}/scenarios/mine`).flush([
      {
        id: 's1',
        name: 'Masks early',
        shareCode: 'abc12345',
        pathogen: 'covid19',
        config: { days: 120, disease: { r0: 2.8 } },
        createdAt: '2026-12-20T10:00:00.000Z',
      },
    ]);
    http.expectOne(`${API}/leaderboard/mine`).flush([
      {
        id: 'g1',
        userId: 'me',
        displayName: 'Konstantin',
        difficulty: 'hard',
        pathogen: 'measles',
        originCityId: 'ohrid',
        seed: 1,
        score: 812,
        grade: 'A',
        deaths: 30,
        livesSaved: 1500,
        days: 180,
        endReason: 'time',
        createdAt: '2026-12-22T10:00:00.000Z',
      },
    ]);
    http.expectOne(`${API}/multiplayer/mine`).flush([]);
    http.expectOne(`${API}/pathogens`).flush([]);
    http.expectOne(`${API}/achievements/mine`).flush([]);
    await settle(fixture);
    expect(el.textContent).toContain('My games');
    expect(el.textContent).toContain('Measles');
    expect(el.textContent).toContain('Ohrid');
    expect(el.textContent).toContain('1,500');
    http.expectNone(`${API}/scenarios/s1/runs`);

    const button = [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('Server runs'))!;
    expect(button.getAttribute('aria-expanded')).toBe('false');
    button.click();
    await settle(fixture);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    http.expectOne(`${API}/scenarios/s1/runs`).flush([
      {
        id: 'r1',
        scenarioId: 's1',
        runs: 50,
        createdAt: '2026-12-21T10:00:00.000Z',
        results: {
          peakInfected: summary(12_000),
          peakDay: summary(60),
          totalInfected: summary(80_000),
          deaths: summary(480),
          attackRate: summary(0.8),
          vaccinated: summary(0),
        },
      },
    ]);
    await settle(fixture);
    expect(el.textContent).toContain('50 runs');
    expect(el.textContent).toContain('12,000');
    http.verify();
  });

  it('says how to get a first game', async () => {
    const { fixture, http, el } = setup();
    await settle(fixture);
    http.expectOne(`${API}/scenarios/mine`).flush([]);
    http.expectOne(`${API}/leaderboard/mine`).flush([]);
    http.expectOne(`${API}/multiplayer/mine`).flush([]);
    http.expectOne(`${API}/pathogens`).flush([]);
    http.expectOne(`${API}/achievements/mine`).flush([]);
    await settle(fixture);
    expect(el.textContent).toContain("You haven't submitted a game yet");
    http.verify();
  });

  it('shows every achievement, the earned ones with their date', async () => {
    const { fixture, http, el } = setup();
    await settle(fixture);
    http.expectOne(`${API}/scenarios/mine`).flush([]);
    http.expectOne(`${API}/leaderboard/mine`).flush([]);
    http.expectOne(`${API}/multiplayer/mine`).flush([]);
    http.expectOne(`${API}/pathogens`).flush([]);
    http.expectOne(`${API}/achievements/mine`).flush([
      { id: 'first_game', earned: true, earnedAt: '2026-12-23T09:00:00.000Z', isNew: false },
      { id: 'grade_s', earned: false, earnedAt: null, isNew: false },
    ]);
    await settle(fixture);
    const cards = el.querySelectorAll('.ach');
    expect(cards).toHaveLength(2);
    expect(cards[0].classList.contains('earned')).toBe(true);
    expect(cards[0].textContent).toContain('First term');
    expect(cards[0].textContent).toContain('23.12.2026');
    expect(cards[1].textContent).toContain('locked');
    expect(el.textContent).toContain('1 / 2');
    http.verify();
  });

  it('lists your multiplayer games with the result, the opponent and the voters', async () => {
    const { fixture, http, el } = setup();
    await settle(fixture);
    http.expectOne(`${API}/scenarios/mine`).flush([]);
    http.expectOne(`${API}/leaderboard/mine`).flush([]);
    http.expectOne(`${API}/pathogens`).flush([]);
    http.expectOne(`${API}/achievements/mine`).flush([]);
    const game = { pathogen: 'covid19', createdAt: '2026-12-27T10:00:00.000Z', side: 'ministry', voters: null, opponent: null };
    http.expectOne(`${API}/multiplayer/mine`).flush([
      { ...game, id: 'a', mode: 'audience', score: 700, won: null, voters: 28 },
      { ...game, id: 'b', mode: 'versus', score: 640, won: true, opponent: 'Ivo' },
      { ...game, id: 'c', mode: 'versus', side: 'virus', score: 360, won: false },
      { ...game, id: 'd', mode: 'computer', score: 610, won: true },
    ]);
    await settle(fixture);
    const rows = [...el.querySelectorAll('.game')].map((r) => r.textContent!.replace(/\s+/g, ' '));
    expect(rows).toHaveLength(4);
    expect(rows[3]).toContain('Won against the computer');
    expect(rows[3]).toContain('Ministry');
    expect(rows[0]).toContain('Audience mode');
    expect(rows[0]).toContain('most voters: 28');
    expect(rows[1]).toContain('Won against Ivo');
    expect(rows[2]).toContain('Lost against a deleted player');
    expect(rows[2]).toContain('Virus');
    http.verify();
  });
});

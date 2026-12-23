import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../core/api/api-url';
import { Auth } from '../../core/auth/auth';
import { I18n } from '../../core/i18n/i18n';
import type { LeaderboardEntry } from '../command/leaderboard-api';
import { Leaderboard } from './leaderboard';

const entry = (id: string, userId: string, displayName: string, score: number): LeaderboardEntry => ({
  id,
  userId,
  displayName,
  difficulty: 'normal',
  pathogen: 'covid19',
  originCityId: 'bitola',
  seed: 1,
  score,
  grade: 'A',
  deaths: 40,
  livesSaved: 900,
  days: 180,
  endReason: 'time',
  createdAt: '2026-12-23T10:00:00.000Z',
});

function setup(apiUrl = 'http://api.test/api') {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: API_URL, useValue: apiUrl },
      { provide: Auth, useValue: { enabled: apiUrl !== '', user: signal({ id: 'me' }) } },
    ],
  });
  TestBed.inject(I18n).set('en');
  const fixture = TestBed.createComponent(Leaderboard);
  return { fixture, http: TestBed.inject(HttpTestingController), el: fixture.nativeElement as HTMLElement };
}

async function settle(fixture: ReturnType<typeof setup>['fixture']) {
  for (let i = 0; i < 3; i++) {
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));
  }
  fixture.detectChanges();
}

describe('Leaderboard page (/leaderboard)', () => {
  it('lists the best games and highlights your own row', async () => {
    const { fixture, http, el } = setup();
    await settle(fixture);
    http
      .expectOne('http://api.test/api/leaderboard?difficulty=normal&limit=20')
      .flush([entry('a', 'other', 'Ana', 820), entry('b', 'me', 'Konstantin', 640)]);
    await settle(fixture);

    const rows = el.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Ana');
    expect(rows[0].classList.contains('me')).toBe(false);
    expect(rows[1].classList.contains('me')).toBe(true);
    expect(rows[1].textContent).toContain('you');
    expect(rows[1].textContent).toContain('Bitola');
    http.verify();
  });

  it('loads another list when a difficulty tab is chosen', async () => {
    const { fixture, http, el } = setup();
    await settle(fixture);
    http.expectOne((r) => r.url.includes('difficulty=normal')).flush([]);
    await settle(fixture);
    expect(el.textContent).toContain('No games on this difficulty yet');

    const hard = [...el.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => b.textContent?.includes('Hard'))!;
    hard.click();
    await settle(fixture);
    expect(hard.getAttribute('aria-pressed')).toBe('true');
    http.expectOne('http://api.test/api/leaderboard?difficulty=hard&limit=20').flush([]);
    http.verify();
  });

  it('asks for nothing when the site has no API', async () => {
    const { fixture, http, el } = setup('');
    await settle(fixture);
    expect(el.textContent).toContain('needs the server');
    http.verify();
  });
});

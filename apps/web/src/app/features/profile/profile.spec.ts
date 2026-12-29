import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { API_URL } from '../../core/api/api-url';
import { Auth } from '../../core/auth/auth';
import { I18n } from '../../core/i18n/i18n';
import { ToastService } from '../../shared/toast';
import { Profile } from './profile';

const API = 'http://api.test/api';
const summary = (median: number) => ({ low: median, median, high: median });

const logout = vi.fn();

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
          logout,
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

describe('Profile page (/profile) (FR-02)', () => {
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

  describe('buttons', () => {
    const scenario = {
      id: 's1',
      name: 'Masks early',
      shareCode: 'abc12345',
      pathogen: 'covid19',
      config: { days: 120, disease: { r0: 2.8 } },
      createdAt: '2026-12-20T10:00:00.000Z',
    };
    async function open() {
      const page = setup();
      await settle(page.fixture);
      page.http.expectOne(`${API}/scenarios/mine`).flush([scenario]);
      for (const url of ['leaderboard/mine', 'multiplayer/mine', 'pathogens', 'achievements/mine']) page.http.expectOne(`${API}/${url}`).flush([]);
      await settle(page.fixture);
      const click = async (text: string) => {
        [...page.el.querySelectorAll('button')].find((b) => b.textContent?.includes(text) || b.getAttribute('aria-label')?.startsWith(text))!.click();
        await settle(page.fixture);
      };
      return { ...page, click, toast: () => TestBed.inject(ToastService).toasts().at(-1)?.tone };
    }

    it('deletes a scenario and loads the list again', async () => {
      const { http, el, click, toast, fixture } = await open();
      await click('Delete');
      http.expectOne({ method: 'DELETE', url: `${API}/scenarios/s1` }).flush(null);
      await settle(fixture);
      expect(toast()).toBe('success');
      http.expectOne(`${API}/scenarios/mine`).flush([]);
      await settle(fixture);
      expect(el.textContent).not.toContain('Masks early');
      http.verify();
    });

    it('keeps the scenario when the server does not answer', async () => {
      const { http, el, click, toast } = await open();
      await click('Delete');
      http.expectOne(`${API}/scenarios/s1`).error(new ProgressEvent('error'));
      expect(toast()).toBe('danger');
      expect(el.textContent).toContain('Masks early');
      http.verify();
    });

    it('logs out and goes to the home page', async () => {
      const { click } = await open();
      const goTo = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      logout.mockReset();
      await click('Log out');
      expect(logout).toHaveBeenCalledOnce();
      expect(goTo).toHaveBeenCalledWith('/');
    });
  });
});

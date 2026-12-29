import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { CITIES, POLICIES } from '@viralnet/engine';
import { settle } from '../../../testing/settle';
import { button, ChartStub, MapStub } from '../../../testing/stubs';
import { API_URL } from '../../core/api/api-url';
import { Auth } from '../../core/auth/auth';
import { I18n } from '../../core/i18n/i18n';
import { Chart } from '../../shared/chart';
import { ToastService } from '../../shared/toast';
import { Command } from './command';
import { MapView3d } from './map-view';

const API = 'http://api.test/api';

describe('Command Center (FR-08–10)', () => {
  let fixture: ComponentFixture<Command>;
  let page: HTMLElement;
  let http: HttpTestingController;
  const t = (key: string, params?: Record<string, string | number>) => TestBed.inject(I18n).t(key, params);
  const command = () => fixture.componentInstance as any;
  const game = () => command().game;
  const toasts = () => TestBed.inject(ToastService).toasts().map((x) => x.text);

  async function open({ loggedIn = false, replay = undefined as string | undefined, api = API } = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: api },
        { provide: Auth, useValue: { isLoggedIn: signal(loggedIn), user: signal(null), token: signal(null) } },
      ],
    });
    TestBed.overrideComponent(Command, { remove: { imports: [MapView3d, Chart] }, add: { imports: [MapStub, ChartStub] } });
    TestBed.inject(I18n).set('en');
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Command);
    fixture.componentRef.setInput('replay', replay);
    page = fixture.nativeElement;
    await settle();
  }
  const click = async (label: string) => {
    button(page, label).click();
    await settle();
  };
  /** Starts a game and stops its clock, so only the test moves the days. */
  const start = async () => {
    page.querySelector<HTMLButtonElement>('.modal .btn-primary')!.click();
    game().setSpeed(0);
    await settle();
  };
  const days = async (count: number) => {
    game().advanceTo(game().snapshot().day + count);
    await settle();
  };
  const press = async (key: string, code = key) => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, code, cancelable: true }));
    await settle(1);
  };

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('viralnet.guide', 'seen');
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('starts the game that was chosen on the first screen', async () => {
    await open();
    page.querySelectorAll<HTMLButtonElement>('.choice')[1].click();
    const city = page.querySelector<HTMLSelectElement>('select')!;
    city.value = 'ohrid';
    city.dispatchEvent(new Event('change'));
    await click(t('diff.hard'));
    const chosen = command().diseases.all()[1].id;
    await start();
    expect(game().setup()).toEqual({ pathogenId: chosen, originCityId: 'ohrid', difficulty: 'hard' });
    expect(page.querySelector('.modal')).toBeNull();
    expect(page.querySelectorAll('.policy')).toHaveLength(POLICIES.length);
  });

  it('turns a measure on, and explains why the vaccine has to wait', async () => {
    await open();
    await start();
    await click(t('policy.masks'));
    expect(button(page, t('policy.masks')).getAttribute('aria-pressed')).toBe('true');
    const day = POLICIES.find((p) => p.id === 'vaccination')!.unlockDay!;
    await click(t('policy.vaccination'));
    expect(button(page, t('policy.vaccination')).getAttribute('aria-pressed')).toBe('false');
    expect(toasts()).toContain(t('cmd.err.locked', { day }));
  });

  it('shows a city clicked on the map, and the country again', async () => {
    await open();
    await start();
    await days(40);
    const map = fixture.debugElement.query(By.directive(MapStub)).componentInstance as MapStub;
    expect(map.cities()).toHaveLength(CITIES.length);
    map.citySelect.emit('bitola');
    await settle();
    expect(page.querySelector('.detail-title')!.textContent).toContain('Bitola');
    await click(t('cmd.backToNation'));
    expect(page.querySelector('.detail-title')!.textContent).toContain(t('cmd.nation'));
    page.querySelector<HTMLButtonElement>('.top-city')!.click();
    expect(game().selectedCityId()).toBe('skopje');
  });

  it('has keys for pause, speed and closing a city, but not while typing', async () => {
    await open();
    await start();
    await press(' ', 'Space');
    expect(game().speed()).toBe(1);
    await press(' ', 'Space');
    expect(game().speed()).toBe(0);
    for (const [key, speed] of [['1', 1], ['2', 2], ['3', 4]] as const) {
      await press(key);
      expect(game().speed()).toBe(speed);
    }
    game().select('ohrid');
    await press('Escape');
    expect(game().selectedCityId()).toBeNull();
    const field = document.body.appendChild(document.createElement('input'));
    field.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
    field.remove();
    expect(game().speed()).toBe(4);
  });

  it('the first game opens the guide with the clock stopped, only once', async () => {
    localStorage.removeItem('viralnet.guide');
    await open();
    const begin = async () => {
      page.querySelector<HTMLButtonElement>('.modal .btn-primary')!.click();
      await settle();
    };
    await begin();
    expect(page.querySelector('vn-guide')).not.toBeNull();
    expect(game().speed()).toBe(0);
    await click(t('guide.skip'));
    expect(page.querySelector('vn-guide')).toBeNull();
    expect(game().speed()).toBe(1);
    game().backToSetup();
    await settle();
    await begin();
    expect(page.querySelector('vn-guide')).toBeNull();
  });

  it('starts the daily challenge with its own seed', async () => {
    await open();
    await click(t('daily.play'));
    expect(game().saved().seed).toBe(command().daily.seed);
    expect(game().setup().pathogenId).toBe(command().daily.pathogenId);
  });

  it('offers to continue a saved game after a refresh', async () => {
    await open();
    await start();
    await days(12);
    game().save();
    TestBed.resetTestingModule();
    await open();
    expect(page.textContent).toContain(t('cmd.savedTitle'));
    await click(t('cmd.continue'));
    expect(game().snapshot().day).toBe(12);
  });

  it('works without an API: no challenge and no leaderboard', async () => {
    await open({ api: '' });
    expect(page.textContent).not.toContain(t('daily.title'));
    await start();
    await days(180);
    expect(page.querySelector('.end')).not.toBeNull();
    expect(page.querySelector('.end-board')).toBeNull();
  });

  describe('end of the game', () => {
    it('asks a guest to log in', async () => {
      await open();
      await start();
      await days(180);
      expect(page.querySelector('.end-board')!.textContent).toContain(t('lead.loginHint'));
      expect(page.querySelector('.grade')!.textContent).toMatch(/^[SABCDF]$/);
      await click(t('end.playAgain'));
      expect(page.querySelector('#setup-title')).not.toBeNull();
    });

    it('sends the moves, never a score, and shows the place and new achievements', async () => {
      await open({ loggedIn: true });
      await start();
      await click(t('policy.masks'));
      await days(180);
      await click(t('lead.submit'));
      const sent = http.expectOne(`${API}/leaderboard`);
      expect(sent.request.body.moves).toEqual([{ day: 0, policyId: 'masks' }]);
      expect(sent.request.body).not.toHaveProperty('score');
      sent.flush({ entry: { difficulty: 'normal' }, rank: 3, best: true, daily: null });
      http.expectOne((r) => r.url.includes('/achievements/mine')).flush([
        { id: 'first_game', isNew: true, earned: true },
        { id: 'survivor', isNew: false, earned: false },
      ]);
      await settle();
      expect(page.querySelector('.end-board-result')!.textContent).toContain('3');
      expect(page.textContent).toContain(t('lead.newBest'));
      expect(toasts()).toEqual([t('ach.new', { title: t('ach.first_game.title') })]);
      expect(localStorage.getItem('viralnet.game')).toBeNull();
    });

    it.each([
      [429, 'auth.errTooMany'],
      [0, 'auth.errServer'],
      [400, 'lead.errFailed'],
    ])('explains why sending failed (%i) and lets you try again', async (status, key) => {
      await open({ loggedIn: true });
      await start();
      await days(180);
      await click(t('lead.submit'));
      const request = http.expectOne(`${API}/leaderboard`);
      if (status) request.flush(null, { status, statusText: 'x' });
      else request.error(new ProgressEvent('error'));
      await settle();
      expect(page.querySelector('.end-board')!.textContent).toContain(t(key));
      await click(t('lead.submit'));
      http.expectOne(`${API}/leaderboard`);
    });
  });

  describe('watching a leaderboard game', () => {
    const replay = {
      id: 'g1',
      userId: 'u',
      displayName: 'Ana',
      difficulty: 'normal',
      pathogen: 'covid19',
      originCityId: 'skopje',
      seed: 5,
      score: 700,
      grade: 'B',
      days: 180,
      moves: [{ day: 3, policyId: 'masks' }],
    };

    it('plays it, jumps to a day and does not let you change it', async () => {
      await open({ replay: 'g1' });
      expect(page.textContent).toContain(t('replay.loading'));
      http.expectOne(`${API}/leaderboard/g1`).flush(replay);
      await settle();
      expect(page.querySelector('.replay')!.textContent).toContain('Ana');
      const slider = page.querySelector<HTMLInputElement>('.replay input')!;
      slider.value = '30';
      slider.dispatchEvent(new Event('input'));
      await settle();
      expect(game().snapshot()).toMatchObject({ day: 30, active: { masks: true, testing: false } });
      await click(t('policy.testing'));
      expect(game().snapshot().active.testing).toBe(false);

      fixture.componentRef.setInput('replay', undefined);
      await settle();
      expect(game().watching()).toBeNull();
      expect(page.querySelector('#setup-title')).not.toBeNull();
    });

    it.each([
      [403, 'replay.errToday'],
      [404, 'replay.errMissing'],
      [410, 'replay.errOld'],
      [500, 'auth.errServer'],
    ])('explains why it can not be watched (%i)', async (status, key) => {
      await open({ replay: 'g1' });
      http.expectOne(`${API}/leaderboard/g1`).flush(null, { status, statusText: 'x' });
      await settle();
      expect(page.querySelector('[role="status"]')!.textContent).toContain(t(key));
    });
  });

  it('says so when the saved game does not fit this version any more', async () => {
    await open();
    vi.spyOn(game(), 'continueSaved').mockReturnValue(false);
    command().continueSaved();
    expect(toasts()).toEqual([t('cmd.savedTooOld')]);
  });
});

import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { CITIES, countVotes, createGame, dailyCost, getPathogen, nationalTotals } from '@viralnet/engine';
import { settle } from '../../../testing/settle';
import { button, MapStub } from '../../../testing/stubs';
import { API_URL } from '../../core/api/api-url';
import { Auth } from '../../core/auth/auth';
import { I18n } from '../../core/i18n/i18n';
import { ToastService } from '../../shared/toast';
import { MapView3d } from '../command/map-view';
import { AudienceHost } from './audience-host';
import { AudienceService, type AudienceState } from './audience.service';

class FakeRoom {
  enabled = true;
  readonly state = signal<AudienceState | null>(null);
  readonly closed = signal(false);
  readonly news = signal<{ id: number; day: number; type: string; cityId?: string }[]>([]);
  answer: unknown = { ok: true, code: 'ABCDE' };
  readonly create = vi.fn(async (_setup: unknown) => this.answer);
  readonly start = vi.fn(async () => this.answer);
  readonly resumeHost = vi.fn(async () => undefined);
  readonly close = vi.fn(async () => {
    this.closed.set(false);
    this.state.set(null);
  });
}

function stateOf(status: AudienceState['status'], change: object = {}): AudienceState {
  const g = createGame({ disease: getPathogen('covid19'), originCityId: 'skopje', difficulty: 'normal', seed: 1 });
  g.active.masks = true;
  const { budget, startBudget, trust, active } = g;
  const game = { day: 4, maxDays: 180, budget, startBudget, trust, active, dailyCost: dailyCost(active), totals: nationalTotals(g.world), cities: g.world.cities };
  return {
    code: 'ABCDE',
    status,
    mayors: 3,
    cityMayors: { skopje: 2, ohrid: 1 },
    nextCount: 10,
    news: [],
    result: null,
    setup: { pathogenId: 'covid19', originCityId: 'skopje', difficulty: 'normal' },
    votes: countVotes([['masks'], ['masks', 'testing'], ['masks']]),
    game: status === 'lobby' ? null : game,
    ...change,
  } as AudienceState;
}

describe('Audience mode, big screen', () => {
  let page: HTMLElement;
  let room: FakeRoom;
  const t = (key: string, params?: Record<string, string | number>) => TestBed.inject(I18n).t(key, params);

  async function open({ loggedIn = true, enabled = true } = {}) {
    room = new FakeRoom();
    room.enabled = enabled;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: 'http://api.test/api' },
        { provide: Auth, useValue: { isLoggedIn: signal(loggedIn), token: signal(null) } },
      ],
    });
    TestBed.overrideComponent(AudienceHost, {
      remove: { imports: [MapView3d], providers: [AudienceService] },
      add: { imports: [MapStub], providers: [{ provide: AudienceService, useValue: room }] },
    });
    TestBed.inject(I18n).set('en');
    page = TestBed.createComponent(AudienceHost).nativeElement;
    await settle();
  }
  const show = async (state: AudienceState) => {
    room.state.set(state);
    await settle();
  };

  beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()));
  afterEach(() => vi.unstubAllGlobals());

  it('needs a login to host, but not to join with a code', async () => {
    await open({ loggedIn: false });
    expect(page.textContent).toContain(t('aud.loginToHost'));
    const goTo = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const code = page.querySelector<HTMLInputElement>('.code-input')!;
    const join = button(page, t('aud.join'));
    expect(join.disabled).toBe(true);
    code.value = ' abcde ';
    code.dispatchEvent(new Event('input'));
    await settle();
    expect(join.disabled).toBe(false);
    code.form!.dispatchEvent(new Event('submit'));
    expect(goTo).toHaveBeenCalledWith(['/audience', 'ABCDE']);
  });

  it('says so when there is no server', async () => {
    await open({ enabled: false });
    expect(page.textContent).toContain(t('mp.noServer'));
  });

  it('opens a room, or explains why not', async () => {
    await open();
    expect(room.resumeHost).toHaveBeenCalled();
    const submit = async () => {
      page.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle();
    };
    await submit();
    expect(room.create).toHaveBeenCalledWith({ pathogenId: 'covid19', originCityId: 'skopje', difficulty: 'normal' });
    expect(TestBed.inject(ToastService).toasts()).toHaveLength(0);
    room.answer = { ok: false, error: 'server' };
    await submit();
    expect(TestBed.inject(ToastService).toasts()).toHaveLength(1);
  });

  it('shows the QR code and starts only when somebody is there', async () => {
    await open();
    await show(stateOf('lobby', { mayors: 0, cityMayors: {} }));
    expect(page.querySelector('vn-qr')).not.toBeNull();
    expect(page.querySelector('.link')!.textContent).toMatch(/\/audience\/ABCDE$/);
    expect(button(page, t('cmd.start')).disabled).toBe(true);
    await show(stateOf('lobby'));
    expect([...page.querySelectorAll('.mayors b')].map((b) => b.textContent)).toEqual(['3', '2']);
    expect(page.querySelector('.mayors')!.textContent).toContain(`/ ${CITIES.length}`);
    button(page, t('cmd.start')).click();
    expect(room.start).toHaveBeenCalled();
  });

  it('shows the votes, what is on and what is still locked', async () => {
    await open();
    room.news.set([{ id: 1, day: 0, type: 'outbreak_start', cityId: 'skopje' }]);
    await show(stateOf('running'));
    const row = (id: string) => [...page.querySelectorAll('.row')].find((r) => r.textContent!.includes(t(`policy.${id}`)))!;
    expect(row('masks').classList).toContain('on');
    expect(row('masks').textContent).toContain('100%');
    expect(row('testing').textContent).toContain('33%');
    expect(row('testing').classList).not.toContain('on');
    expect(row('vaccination').textContent).toMatch(/\d/);
    expect(page.querySelector('.next')!.textContent).toContain(t('aud.nextCount', { days: 6 }));
    expect(page.querySelectorAll('.news-list li')).toHaveLength(1);
  });

  it('shows the result with the three best cities', async () => {
    await open();
    const cities = ['ohrid', 'bitola', 'skopje', 'veles'].map((cityId, i) => ({ cityId, infectedShare: i / 10 }));
    const score = { score: 640, grade: 'B', livesSaved: 1200, deaths: 90 };
    await show(stateOf('finished', { nextCount: null, result: { score, cities } }));
    expect([...page.querySelectorAll('.podium b')].map((b) => b.textContent)).toEqual(['Ohrid', 'Bitola', 'Skopje']);
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    button(page, t('mp.again')).click();
    await settle();
    expect(page.querySelector('.lobby')).not.toBeNull();
  });

  it('goes back to the form when the room is gone', async () => {
    await open();
    await show(stateOf('running'));
    room.closed.set(true);
    await settle();
    expect(room.close).toHaveBeenCalled();
    expect(TestBed.inject(ToastService).toasts()[0].text).toBe(t('aud.closed'));
    expect(page.querySelector('.lobby')).not.toBeNull();
  });
});

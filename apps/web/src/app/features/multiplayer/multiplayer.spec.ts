import { Component, input, output, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { MUTATION_RULES, VIRUS_RULES } from '@viralnet/engine';
import { API_URL } from '../../core/api/api-url';
import { Auth } from '../../core/auth/auth';
import { I18n } from '../../core/i18n/i18n';
import { ToastService } from '../../shared/toast';
import { MapView3d } from '../command/map-view';
import { Multiplayer } from './multiplayer';
import { type RoomState, VersusService } from './versus.service';

/** deck.gl needs WebGL; the stub lets a test "click" a city. */
@Component({ selector: 'vn-map-view', template: '' })
class MapStub {
  readonly cities = input<unknown[]>([]);
  readonly tick = input(0);
  readonly selectedId = input<string | null>(null);
  readonly lang = input('mk');
  readonly travel = input(1);
  readonly citySelect = output<string | null>();
}

class FakeVersus {
  readonly enabled = true;
  readonly connected = signal(true);
  readonly state = signal<RoomState | null>(null);
  readonly side = signal<'ministry' | 'virus' | null>(null);
  readonly news = signal([]);
  readonly isHost = signal(false);
  readonly lost = signal(false);
  readonly calls: [string, unknown][] = [];
  create = async (setup: unknown, side: unknown, computer: unknown) => (this.calls.push(['create', { setup, side, computer }]), { ok: true as const });
  join = async (code: string) => (this.calls.push(['join', code]), { ok: true as const });
  watch = async (code: string) => (this.calls.push(['watch', code]), { ok: true as const });
  start = async () => ({ ok: true as const });
  act = async (move: unknown) => (this.calls.push(['act', move]), { ok: true as const });
  leave = async () => undefined;
}

function runningState(): RoomState {
  return {
    code: 'ABCDE',
    disease: { mk: 'COVID-19', en: 'COVID-19' },
    status: 'running',
    setup: { pathogenId: 'covid19', originCityId: 'skopje', difficulty: 'normal' },
    hostSide: 'ministry',
    seats: { ministry: { name: 'Ana', connected: true }, virus: { name: 'Boris', connected: true } },
    computer: null,
    spectators: 0,
    game: {
      day: 25,
      maxDays: 180,
      budget: 2900,
      startBudget: 3000,
      trust: 66,
      compliance: 0.8,
      dailyCost: 0,
      active: { masks: false, testing: false, distancing: false, schools: false, travel: false, lockdown: false, hospitals: false, vaccination: false, campaign: false },
      virusPoints: 50,
      variants: [],
      r0: 2.8,
      ifr: 0.006,
      endReason: null,
      totals: { S: 1, E: 0, I: 100, R: 0, D: 2, V: 0, population: 103, cumulativeInfected: 100 },
      cities: [],
    },
    news: [],
    history: [],
    result: null,
  };
}

function setup(loggedIn = true) {
  const fake = new FakeVersus();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), { provide: API_URL, useValue: '' }, { provide: Auth, useValue: { isLoggedIn: signal(loggedIn), user: signal(null) } }],
  });
  TestBed.overrideComponent(Multiplayer, {
    remove: { imports: [MapView3d], providers: [VersusService] },
    add: { imports: [MapStub], providers: [{ provide: VersusService, useValue: fake }] },
  });
  TestBed.inject(I18n).set('en');
  const fixture = TestBed.createComponent(Multiplayer);
  fixture.detectChanges();
  return { fixture, fake, el: fixture.nativeElement as HTMLElement };
}

const button = (el: HTMLElement, text: string) =>
  [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes(text))!;

describe('Virus vs Ministry page (/multiplayer) (FR-11–13)', () => {
  it('creates a room with the chosen setup and side', async () => {
    const { fixture, fake, el } = setup();
    button(el, 'Virus').click();
    fixture.detectChanges();
    button(el, 'Create a room').click();
    await fixture.whenStable();
    expect(fake.calls).toEqual([['create', { setup: { pathogenId: 'covid19', originCityId: 'skopje', difficulty: 'normal' }, side: 'virus', computer: false }]]);
  });

  it('plays against the computer, also without an account', async () => {
    const { fixture, fake, el } = setup(false);
    expect(button(el, 'Create a room')).toBeUndefined();
    button(el, 'Hard').click();
    fixture.detectChanges();
    button(el, 'Play against the computer').click();
    await fixture.whenStable();
    expect(fake.calls).toEqual([['create', { setup: { pathogenId: 'covid19', originCityId: 'skopje', difficulty: 'hard' }, side: 'ministry', computer: true }]]);

    const state = runningState();
    state.computer = 'virus';
    state.seats = { ministry: { name: '', connected: true }, virus: { name: '', connected: true } };
    state.history = [{ day: 6, side: 'virus', name: '', action: { type: 'outbreak', cityId: 'ohrid' } }];
    fake.state.set(state);
    fixture.detectChanges();
    expect(el.textContent).toContain('Ministry · Guest');
    expect(el.textContent).toContain('Virus · Computer');
    expect(el.querySelector('.history')?.textContent).toContain('Computer: outbreak in Ohrid');
  });

  it('lets a player with an account choose the opponent, and warns about the fastest diseases', () => {
    const { fixture, el } = setup();
    expect(el.textContent).not.toContain('almost always wins');
    button(el, 'Computer').click();
    fixture.detectChanges();
    expect(button(el, 'Computer').getAttribute('aria-pressed')).toBe('true');
    expect(button(el, 'Play against the computer')).toBeDefined();
    const disease = el.querySelector('select')!;
    disease.value = 'measles';
    disease.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(el.textContent).toContain('almost always wins');
  });

  it('fills in the code from an invite link, and guests can watch', async () => {
    const { fixture, fake, el } = setup(false);
    fixture.componentRef.setInput('code', 'abcde');
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('.code-input')!.value).toBe('ABCDE');
    expect([...el.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Play')).toBe(false);
    expect(el.textContent).toContain('Log in to play');
    button(el, 'Watch').click();
    await fixture.whenStable();
    expect(fake.calls).toEqual([['watch', 'ABCDE']]);
  });

  it('lets the Virus pick a city on the map or in the list and start an outbreak there', async () => {
    const { fixture, fake, el } = setup();
    fake.side.set('virus');
    fake.state.set(runningState());
    fixture.detectChanges();
    const outbreak = button(el, 'Outbreak');
    expect(outbreak.disabled).toBe(true);
    expect(button(el, 'Face masks').disabled).toBe(true);

    fixture.debugElement.query((d) => d.componentInstance instanceof MapStub).componentInstance.citySelect.emit('ohrid');
    fixture.detectChanges();
    // The list shows the city from the map, and works without the map.
    const target = [...el.querySelectorAll('select')].find((s) => s.closest('label')?.textContent?.includes('Target city'))!;
    expect(target.value).toBe('ohrid');
    target.value = 'bitola';
    target.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(outbreak.disabled).toBe(false);
    outbreak.click();
    await fixture.whenStable();
    expect(fake.calls).toEqual([['act', { type: 'outbreak', cityId: 'bitola' }]]);
  });

  it('lets the Ministry use its measures but not the Virus buttons', async () => {
    const { fixture, fake, el } = setup();
    fake.side.set('ministry');
    fake.state.set(runningState());
    fixture.detectChanges();
    expect(button(el, 'Spreads 30% faster').disabled).toBe(true);
    button(el, 'Face masks').click();
    await fixture.whenStable();
    expect(fake.calls).toEqual([['act', { type: 'policy', policyId: 'masks' }]]);
  });

  it('lists the moves of both players and who is offline (FR-13)', () => {
    const { fixture, fake, el } = setup();
    const state = runningState();
    state.seats.virus = { name: 'Boris', connected: false };
    state.spectators = 3;
    state.history = [
      { day: 30, side: 'virus', name: 'Boris', action: { type: 'mutate', kind: 'deadly' } },
      { day: 12, side: 'virus', name: 'Boris', action: { type: 'outbreak', cityId: 'ohrid' } },
      { day: 0, side: 'ministry', name: 'Ana', action: { type: 'policy', policyId: 'masks' }, on: true },
    ];
    fake.state.set(state);
    fixture.detectChanges();
    const lines = [...el.querySelectorAll('.history li')].map((li) => li.textContent?.replace(/\s+/g, ' ').trim());
    expect(lines).toEqual([
      'Day 30 Boris: mutation: 60% higher fatality',
      'Day 12 Boris: outbreak in Ohrid',
      'Day 0 Ana: Face masks on',
    ]);
    expect(el.textContent).toContain('offline');
    expect(el.querySelector('.hud')?.textContent).toContain('3');
  });

  it('shows the winner at the end', () => {
    const { fixture, fake, el } = setup();
    fake.state.set({ ...runningState(), status: 'finished', result: { ministry: 640, virus: 360, winner: 'ministry' } });
    fixture.detectChanges();
    expect(el.textContent).toContain('The Ministry wins!');
    expect(el.textContent).toContain('640');
  });

  it('joins with a code typed in small letters', async () => {
    const { fixture, fake, el } = setup();
    const code = el.querySelector<HTMLInputElement>('.code-input')!;
    code.value = 'abcde';
    code.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Play')!.click();
    await fixture.whenStable();
    expect(fake.calls).toEqual([['join', 'ABCDE']]);
  });

  it.each([
    ['full', 'mp.err.full'],
    ['something new', 'mp.err.server'],
  ])('explains why the server refused (%s)', async (error, key) => {
    const { fixture, fake, el } = setup();
    fake.create = async () => ({ ok: false, error }) as never;
    button(el, 'Create a room').click();
    await fixture.whenStable();
    expect(TestBed.inject(ToastService).toasts().at(-1)).toMatchObject({ tone: 'danger', text: TestBed.inject(I18n).t(key) });
    fixture.detectChanges();
    expect(button(el, 'Create a room').disabled).toBe(false);
  });

  it('keeps the chosen city when an outbreak was refused, and forgets it after a good one', async () => {
    const { fixture, fake } = setup();
    fake.side.set('virus');
    fake.state.set(runningState());
    fixture.detectChanges();
    const page = fixture.componentInstance as any;
    const accept = fake.act;
    page.selectCity('ohrid');
    fake.act = async () => ({ ok: false, error: 'not_enough' }) as never;
    await page.move({ type: 'outbreak', cityId: 'ohrid' });
    expect(page.target()).toBe('ohrid');
    fake.act = accept;
    await page.move({ type: 'outbreak', cityId: 'ohrid' });
    expect(page.target()).toBeNull();
  });

  it('only the Virus can choose a city', () => {
    const { fixture, fake } = setup();
    fake.side.set('ministry');
    fake.state.set(runningState());
    const page = fixture.componentInstance as any;
    page.selectCity('ohrid');
    expect(page.target()).toBeNull();
  });

  it('lets the Virus mutate only from the first possible day, with enough points and once per kind', () => {
    const { fake, fixture } = setup();
    const can = (side: 'virus' | 'ministry', change: object) => {
      fake.side.set(side);
      const state = runningState();
      fake.state.set({ ...state, game: { ...state.game!, day: MUTATION_RULES.firstDay, virusPoints: VIRUS_RULES.mutationCost, ...change } });
      return (fixture.componentInstance as any).canMutate('deadly');
    };
    expect(can('virus', {})).toBe(true);
    expect(can('ministry', {})).toBe(false);
    expect(can('virus', { day: MUTATION_RULES.firstDay - 1 })).toBe(false);
    expect(can('virus', { virusPoints: VIRUS_RULES.mutationCost - 1 })).toBe(false);
    expect(can('virus', { variants: [{ kind: 'deadly' }] })).toBe(false);
    expect(can('virus', { variants: [{ kind: 'escape' }] })).toBe(true);
  });

  it('copies the invite link, or shows it when the browser does not allow that', async () => {
    const { fixture } = setup();
    const last = () => TestBed.inject(ToastService).toasts().at(-1)?.text;
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const link = `${location.origin}/multiplayer?code=ABCDE`;
    await (fixture.componentInstance as any).copyLink('ABCDE');
    expect(writeText).toHaveBeenCalledWith(link);
    expect(last()).not.toBe(link);
    writeText.mockRejectedValue(new Error('not allowed'));
    await (fixture.componentInstance as any).copyLink('ABCDE');
    expect(last()).toBe(link);
    vi.unstubAllGlobals();
  });

  it('says so when the game is lost with the connection', () => {
    const { fixture, fake } = setup();
    fake.lost.set(true);
    fixture.detectChanges();
    expect(TestBed.inject(ToastService).toasts().at(-1)?.text).toBe(TestBed.inject(I18n).t('mp.lost'));
  });
});

import { DIFFICULTIES, getPathogen, VIRUS_RULES } from '@viralnet/engine';
import { InMemoryGameRecordStore } from './game-record.store.js';
import { MAX_GUEST_ROOMS, MAX_ROOMS, parseAction, parseSetup, RoomManager, type RoomState } from './rooms.js';

const setup = { pathogenId: 'covid19', originCityId: 'skopje', difficulty: 'normal' };
const ana = { id: 'u-ana', displayName: 'Ana' };
const boris = { id: 'u-boris', displayName: 'Boris' };
const vesna = { id: 'u-vesna', displayName: 'Vesna' };
const DAY_MS = 10;

/** Remembers the ids of the games it saved, so a test can read them back. */
class RecordingStore extends InMemoryGameRecordStore {
  readonly ids: string[] = [];
  override async start(...args: Parameters<InMemoryGameRecordStore['start']>): Promise<string> {
    const id = await super.start(...args);
    this.ids.push(id);
    return id;
  }
}

function setupRooms() {
  const store = new RecordingStore();
  const rooms = new RoomManager(store, DAY_MS);
  const updates: RoomState[] = [];
  rooms.onUpdate((_code, state) => updates.push(state));
  return { store, rooms, updates };
}

/** Lets the saved session id arrive (the store is async). */
const flush = () => vi.advanceTimersByTimeAsync(0);

describe('RoomManager (Virus vs Ministry) (FR-11–13)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('creates a room with a code, and the second player takes the other side', () => {
    const { rooms } = setupRooms();
    const code = rooms.create(ana, setup, 'virus');
    expect(code).toMatch(/^[A-Z]{5}$/);
    expect(rooms.join(code.toLowerCase(), boris)).toBe('ministry');
    expect(rooms.state(code).seats).toEqual({ ministry: { name: 'Boris', connected: true }, virus: { name: 'Ana', connected: true } });
    expect(() => rooms.join(code, vesna)).toThrow('full');
    expect(rooms.join(code, ana)).toBe('virus');
    expect(() => rooms.join('NOPE1', vesna)).toThrow('not_found');
  });

  it('refuses a seat that is taken and a bad setup', () => {
    const { rooms } = setupRooms();
    const code = rooms.create(ana, setup, 'ministry');
    expect(() => rooms.join(code, boris, 'ministry')).toThrow('side_taken');
    expect(() => rooms.create(ana, { ...setup, pathogenId: 'zombie' }, 'virus')).toThrow('bad_request');
    expect(() => rooms.create(ana, setup, 'referee')).toThrow('bad_request');
  });

  it('only the host starts, and only with both players', () => {
    const { rooms } = setupRooms();
    const code = rooms.create(ana, setup, 'ministry');
    expect(() => rooms.start(code, ana.id)).toThrow('not_ready');
    rooms.join(code, boris);
    expect(() => rooms.start(code, boris.id)).toThrow('not_host');
    rooms.start(code, ana.id);
    expect(rooms.state(code).status).toBe('running');
    expect(() => rooms.join(code, vesna)).toThrow('running');
    rooms.stopAll();
  });

  it('runs the game on the server, one day per tick, and checks every move', async () => {
    const { rooms, updates } = setupRooms();
    const code = rooms.create(ana, setup, 'ministry');
    rooms.join(code, boris);
    rooms.start(code, ana.id);
    await flush();
    vi.advanceTimersByTime(DAY_MS * 3);
    expect(rooms.state(code).game?.day).toBe(3);
    expect(updates.at(-1)?.game?.day).toBe(3);

    rooms.act(code, ana.id, { type: 'policy', policyId: 'masks' });
    expect(rooms.state(code).game?.active.masks).toBe(true);
    rooms.act(code, boris.id, { type: 'outbreak', cityId: 'ohrid' });
    expect(rooms.state(code).game?.virusPoints).toBeLessThan(VIRUS_RULES.startPoints);
    expect(rooms.state(code).history.map((h) => [h.name, h.action.type, h.on])).toEqual([
      ['Boris', 'outbreak', undefined],
      ['Ana', 'policy', true],
    ]);
    rooms.act(code, ana.id, { type: 'policy', policyId: 'masks' });
    expect(rooms.state(code).history[0]).toMatchObject({ name: 'Ana', on: false });
    rooms.act(code, ana.id, { type: 'policy', policyId: 'masks' });

    expect(() => rooms.act(code, ana.id, { type: 'outbreak', cityId: 'ohrid' })).toThrow('bad_request');
    expect(() => rooms.act(code, boris.id, { type: 'policy', policyId: 'masks' })).toThrow('bad_request');
    expect(() => rooms.act(code, vesna.id, { type: 'policy', policyId: 'masks' })).toThrow('not_player');
    expect(() => rooms.act(code, boris.id, { type: 'outbreak', cityId: 'bitola' })).toThrow('refused_points');
    expect(() => rooms.act(code, ana.id, { type: 'policy', policyId: 'vaccination' })).toThrow('refused_locked');
    rooms.stopAll();
  });

  it('finishes after 180 days, scores both sides and saves the game', async () => {
    const { rooms, store } = setupRooms();
    const code = rooms.create(ana, setup, 'ministry');
    rooms.join(code, boris);
    rooms.start(code, ana.id);
    await flush();
    rooms.act(code, ana.id, { type: 'policy', policyId: 'masks' });
    vi.advanceTimersByTime(DAY_MS * 200);
    await flush();

    const state = rooms.state(code);
    expect(state.status).toBe('finished');
    expect(state.result!.ministry + state.result!.virus).toBe(1000);
    expect(() => rooms.act(code, ana.id, { type: 'policy', policyId: 'testing' })).toThrow('refused_over');

    const record = await store.find(store.ids[0]);
    expect(record?.status).toBe('finished');
    expect(record?.players.find((p) => p.side === 'ministry')).toEqual({ userId: ana.id, side: 'ministry', score: state.result!.ministry });
    expect(record?.events).toEqual([{ day: 0, action: { side: 'ministry', userId: ana.id, type: 'policy', policyId: 'masks' } }]);
  });

  it('counts spectators, frees a lobby seat on leaving and keeps a game seat', () => {
    const { rooms } = setupRooms();
    const code = rooms.create(ana, setup, 'ministry');
    rooms.join(code, boris);
    rooms.watch(code, 'socket-1');
    expect(rooms.state(code).spectators).toBe(1);
    rooms.disconnect(code, 'socket-1');
    expect(rooms.state(code).spectators).toBe(0);

    rooms.disconnect(code, 'socket-boris', boris.id);
    expect(rooms.state(code).seats.virus).toBeNull();
    rooms.join(code, boris);
    rooms.start(code, ana.id);
    rooms.disconnect(code, 'socket-boris', boris.id);
    expect(rooms.state(code).seats.virus).toEqual({ name: 'Boris', connected: false });
    expect(rooms.join(code, boris)).toBe('virus');
    expect(rooms.state(code).seats.virus?.connected).toBe(true);
    rooms.stopAll();
  });

  it('removes an empty lobby at once and quiet rooms later', () => {
    const { rooms } = setupRooms();
    const code = rooms.create(ana, setup, 'ministry');
    rooms.disconnect(code, 'socket-ana', ana.id);
    expect(rooms.size).toBe(0);
    rooms.create(ana, setup, 'ministry');
    rooms.sweep(Date.now() + 31 * 60 * 1000);
    expect(rooms.size).toBe(0);
  });

  it('plays with a disease an admin added, also when it is not in the list any more', () => {
    const { rooms, updates } = setupRooms();
    const zombie = { ...getPathogen('covid19'), id: 'custom-1', name: { mk: 'Зомби', en: 'Zombie' }, r0: 9 };
    const custom = { ...setup, pathogenId: 'custom-1' };
    expect(() => rooms.create(ana, custom, 'ministry')).toThrow('bad_request');
    const code = rooms.create(ana, custom, 'ministry', [zombie]);
    expect(rooms.state(code).disease).toEqual({ mk: 'Зомби', en: 'Zombie' });
    rooms.join(code, boris);
    rooms.start(code, ana.id);
    expect(updates.at(-1)?.game?.r0).toBe(9);
    rooms.stopAll();
  });

  it('plays a whole game against the computer and saves it with one player', async () => {
    const { rooms, store } = setupRooms();
    const code = rooms.create(ana, setup, 'ministry', undefined, true);
    expect(rooms.state(code)).toMatchObject({ computer: 'virus', seats: { ministry: { name: 'Ana' }, virus: { name: '', connected: true } } });
    expect(() => rooms.join(code, boris)).toThrow('full');
    rooms.start(code, ana.id);
    await flush();
    rooms.act(code, ana.id, { type: 'policy', policyId: 'masks' });
    vi.advanceTimersByTime(DAY_MS * 200);
    await flush();
    const state = rooms.state(code);
    expect(state.status).toBe('finished');
    expect(state.history.some((h) => h.side === 'virus' && h.action.type === 'mutate')).toBe(true);
    const record = await store.find(store.ids[0]);
    expect(record).toMatchObject({ mode: 'computer', status: 'finished', players: [{ userId: ana.id, side: 'ministry', score: state.result!.ministry }] });
  });

  it('gives the Ministry the hard start when you are the Virus and choose easy', () => {
    const { rooms } = setupRooms();
    const code = rooms.create(ana, { ...setup, difficulty: 'easy' }, 'virus', undefined, true);
    rooms.start(code, ana.id);
    expect(rooms.state(code).game?.startBudget).toBe(DIFFICULTIES.hard.budget);
    rooms.stopAll();
  });

  it('lets a guest play only against the computer, without saving, until they leave', async () => {
    const { rooms, store } = setupRooms();
    const guest = { id: 'guest:1', displayName: '', guest: true };
    expect(() => rooms.create(guest, setup, 'virus')).toThrow('login');
    const code = rooms.create(guest, setup, 'virus', undefined, true);
    rooms.start(code, guest.id);
    await flush();
    rooms.act(code, guest.id, { type: 'outbreak', cityId: 'ohrid' });
    vi.advanceTimersByTime(DAY_MS * 5);
    expect(rooms.state(code).game?.day).toBe(5);
    expect(store.ids).toEqual([]);
    rooms.disconnect(code, '1', guest.id);
    expect(rooms.size).toBe(0);

    for (let i = 0; i < MAX_GUEST_ROOMS; i++) rooms.create({ ...guest, id: `guest:${i}` }, setup, 'virus', undefined, true);
    expect(() => rooms.create(guest, setup, 'virus', undefined, true)).toThrow('too_many_rooms');
    expect(rooms.create(ana, setup, 'virus')).toMatch(/^[A-Z]{5}$/);
  });

  it('has room for a limited number of games, also for people with an account', () => {
    const { rooms } = setupRooms();
    const codes = Array.from({ length: MAX_ROOMS }, (_, i) => rooms.create({ ...ana, id: `u-${i}` }, setup, 'ministry'));
    expect(new Set(codes).size).toBe(MAX_ROOMS);
    expect(() => rooms.create(ana, setup, 'ministry')).toThrow('too_many_rooms');
    rooms.disconnect(codes[0], 'socket', 'u-0');
    expect(rooms.create(ana, setup, 'ministry')).toMatch(/^[A-Z]{5}$/);
    expect(rooms.size).toBe(MAX_ROOMS);
  });

  it('can not be started twice, and nobody moves before the start', () => {
    const { rooms } = setupRooms();
    const code = rooms.create(ana, setup, 'ministry');
    rooms.join(code, boris);
    expect(() => rooms.act(code, ana.id, { type: 'policy', policyId: 'masks' })).toThrow('refused_over');
    rooms.start(code, ana.id);
    vi.advanceTimersByTime(DAY_MS * 4);
    expect(() => rooms.start(code, ana.id)).toThrow('running');
    expect(rooms.state(code).game?.day).toBe(4);
    rooms.stopAll();
  });

  it('tells everyone about every change, and each piece of news once', () => {
    const { rooms, updates } = setupRooms();
    const code = rooms.create(ana, setup, 'ministry');
    const changes = (run: () => void) => {
      const before = updates.length;
      run();
      return updates.length - before;
    };
    expect(changes(() => rooms.join(code, boris))).toBe(1);
    expect(changes(() => rooms.watch(code, 'socket-1'))).toBe(1);
    expect(changes(() => rooms.disconnect(code, 'socket-1'))).toBe(1);
    expect(changes(() => rooms.disconnect('ZZZZZ', 'socket-1'))).toBe(0);
    expect(changes(() => rooms.start(code, ana.id))).toBe(1);
    expect(updates.at(-1)!.news.map((n) => n.type)).toEqual(['outbreak_start']);
    expect(changes(() => rooms.act(code, ana.id, { type: 'policy', policyId: 'masks' }))).toBe(1);
    expect(updates.at(-1)!.news).toHaveLength(1);
    expect(changes(() => rooms.join(code, boris))).toBe(1);
    expect(updates.at(-1)!.news).toEqual([]);
    rooms.stopAll();
  });

  it('gives out copies: changing what a browser gets does not change the game', () => {
    const { rooms } = setupRooms();
    const code = rooms.create(ana, setup, 'ministry');
    rooms.join(code, boris);
    rooms.start(code, ana.id);
    const { game } = rooms.state(code);
    expect(game!.cities[0]).not.toHaveProperty('history');
    game!.cities[0].I = -5;
    game!.active.lockdown = true;
    expect(rooms.state(code).game!.cities[0].I).not.toBe(-5);
    expect(rooms.state(code).game!.active.lockdown).toBe(false);
    rooms.stopAll();
  });

  it('removes only rooms that are quiet for more than half an hour, and never a running game', () => {
    const { rooms } = setupRooms();
    const lobby = rooms.create(vesna, setup, 'ministry');
    const running = rooms.create(ana, setup, 'ministry');
    rooms.join(running, boris);
    rooms.start(running, ana.id);
    const minutes = (n: number) => Date.now() + n * 60 * 1000;
    rooms.sweep(minutes(30));
    expect(rooms.state(lobby).status).toBe('lobby');
    rooms.sweep(minutes(30) + 1);
    expect(() => rooms.state(lobby)).toThrow('not_found');
    rooms.sweep(minutes(600));
    expect(rooms.state(running).status).toBe('running');
    rooms.stopAll();
  });

  it('leaves no clock behind when a game ends, a guest leaves or the server stops', () => {
    const { rooms } = setupRooms();
    const guest = { id: 'guest:1', displayName: '', guest: true };
    const guestRoom = rooms.create(guest, setup, 'virus', undefined, true);
    rooms.start(guestRoom, guest.id);
    const code = rooms.create(ana, setup, 'ministry', undefined, true);
    rooms.start(code, ana.id);
    expect(vi.getTimerCount()).toBe(2);
    rooms.disconnect(guestRoom, '1', guest.id);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(DAY_MS * 200);
    expect(rooms.state(code).status).toBe('finished');
    expect(vi.getTimerCount()).toBe(0);

    const last = rooms.create(ana, setup, 'ministry', undefined, true);
    rooms.start(last, ana.id);
    rooms.stopAll();
    expect(vi.getTimerCount()).toBe(0);
  });

  describe('when the database is slow or away', () => {
    async function play(start: (real: () => Promise<string>) => Promise<string>) {
      const { rooms, store } = setupRooms();
      const real = store.start.bind(store);
      vi.spyOn(store, 'start').mockImplementation((...args) => start(() => real(...args)));
      const code = rooms.create(ana, setup, 'ministry');
      rooms.join(code, boris);
      rooms.start(code, ana.id);
      rooms.act(code, ana.id, { type: 'policy', policyId: 'masks' });
      await vi.advanceTimersByTimeAsync(DAY_MS * 2);
      rooms.act(code, boris.id, { type: 'outbreak', cityId: 'ohrid' });
      return { rooms, store, code };
    }

    it('still saves the moves that were made before it answered, in order', async () => {
      const slow = new Promise((resolve) => setTimeout(resolve, DAY_MS * 5));
      const { rooms, store } = await play((real) => slow.then(real));
      expect(store.ids).toEqual([]);
      await vi.advanceTimersByTimeAsync(DAY_MS * 5);
      const record = await store.find(store.ids[0]);
      expect(record?.events.map((e) => [e.day, (e.action as { type: string }).type])).toEqual([
        [0, 'policy'],
        [2, 'outbreak'],
      ]);
      rooms.stopAll();
    });

    it('goes on without saving when it never answers', async () => {
      const { rooms, store, code } = await play(() => Promise.reject(new Error('no database')));
      await vi.advanceTimersByTimeAsync(DAY_MS * 200);
      expect(rooms.state(code)).toMatchObject({ status: 'finished', result: { winner: expect.any(String) } });
      expect(store.ids).toEqual([]);
    });

    it('one move that could not be saved does not lose the others', async () => {
      const { rooms, store } = setupRooms();
      vi.spyOn(store, 'addEvent').mockRejectedValueOnce(new Error('hiccup'));
      const code = rooms.create(ana, setup, 'ministry');
      rooms.join(code, boris);
      rooms.start(code, ana.id);
      rooms.act(code, ana.id, { type: 'policy', policyId: 'masks' });
      rooms.act(code, ana.id, { type: 'policy', policyId: 'testing' });
      await vi.advanceTimersByTimeAsync(DAY_MS * 200);
      const record = await store.find(store.ids[0]);
      expect(record).toMatchObject({ status: 'finished', events: [{ day: 0, action: { policyId: 'testing' } }] });
    });
  });

  it('reads only known moves and setups', () => {
    expect(() => parseAction({ type: 'dance', policyId: 'masks', cityId: 'ohrid', kind: 'deadly' })).toThrow('bad_request');
    expect(() => parseAction({ type: 'mutate' })).toThrow('bad_request');
    expect(() => parseSetup({ ...setup, originCityId: 'paris' })).toThrow('bad_request');
    expect(() => parseSetup({ ...setup, difficulty: ['easy'] })).toThrow('bad_request');
    expect(parseAction({ type: 'mutate', kind: 'deadly' })).toEqual({ type: 'mutate', kind: 'deadly' });
    expect(() => parseAction({ type: 'mutate', kind: 'zombie' })).toThrow();
    expect(() => parseAction({ type: 'outbreak', cityId: 'paris' })).toThrow();
    expect(() => parseAction({ type: 'policy', policyId: 'teleport' })).toThrow();
    expect(() => parseAction(null)).toThrow();
    expect(parseSetup(setup)).toEqual({ setup, disease: getPathogen(setup.pathogenId) });
    expect(() => parseSetup({ ...setup, difficulty: 'nightmare' })).toThrow();
  });
});

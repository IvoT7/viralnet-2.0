import { AudienceManager, type AudienceState, MAX_AUDIENCE_ROOMS, MAX_MAYORS } from './audience.js';
import { InMemoryGameRecordStore } from './game-record.store.js';

const setup = { pathogenId: 'covid19', originCityId: 'skopje', difficulty: 'normal' };
const host = { id: 'u-host', displayName: 'Ana' };
const DAY_MS = 10;

class RecordingStore extends InMemoryGameRecordStore {
  readonly ids: string[] = [];
  override async start(...args: Parameters<InMemoryGameRecordStore['start']>): Promise<string> {
    const id = await super.start(...args);
    this.ids.push(id);
    return id;
  }
}

function setupRoom() {
  const store = new RecordingStore();
  const rooms = new AudienceManager(store, DAY_MS);
  const updates: AudienceState[] = [];
  const closed: string[] = [];
  rooms.listen(
    (_code, state) => updates.push(state),
    (code) => closed.push(code),
  );
  return { store, rooms, updates, closed, code: rooms.create(host, setup) };
}

const days = (n: number) => vi.advanceTimersByTimeAsync(n * DAY_MS);

describe('AudienceManager', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('phones join as mayors, and the room shows how many each city has', () => {
    const { rooms, code } = setupRoom();
    expect(() => rooms.start(code)).toThrow('not_ready');
    rooms.join(code, 's1', 'ohrid');
    rooms.join(code, 's2', 'ohrid');
    rooms.join(code, 's3', 'bitola');
    expect(rooms.look(code)).toEqual({ status: 'lobby', cityMayors: { ohrid: 2, bitola: 1 } });
    expect(rooms.state(code).mayors).toBe(3);
    expect(() => rooms.join(code, 's4', 'atlantis')).toThrow('bad_request');
    expect(() => rooms.join('ZZZZZ', 's4', 'ohrid')).toThrow('not_found');
  });

  it('counts the votes at the start and then every 10 days', async () => {
    const { rooms, code } = setupRoom();
    for (const s of ['s1', 's2', 's3']) rooms.join(code, s, 'ohrid');
    rooms.vote(code, 's1', { policies: ['masks'] });
    rooms.vote(code, 's2', { policies: ['masks', 'testing'] });
    rooms.start(code);
    expect(rooms.state(code).votes.voters).toBe(2);
    expect(rooms.state(code).game?.active).toMatchObject({ masks: true, testing: false });

    rooms.vote(code, 's1', { policies: ['testing'] });
    await days(9);
    expect(rooms.state(code)).toMatchObject({ nextCount: 10, game: { day: 9, active: { masks: true, testing: false } } });
    await days(1);
    expect(rooms.state(code)).toMatchObject({ nextCount: 20, game: { day: 10, active: { masks: false, testing: true } } });
    rooms.stopAll();
  });

  it('a phone that drops out stops counting, and comes back as the same mayor', () => {
    const { rooms, code } = setupRoom();
    const seat = rooms.join(code, 's1', 'ohrid');
    rooms.join(code, 's2', 'bitola');
    rooms.vote(code, 's1', { policies: ['masks', 'zombies', 'masks'] });
    rooms.disconnect(code, 's1');
    expect(rooms.state(code)).toMatchObject({ mayors: 1, votes: { voters: 0 } });
    expect(rooms.join(code, 's9', 'debar', seat.mayorId)).toEqual({ mayorId: seat.mayorId, cityId: 'ohrid', ballot: ['masks'] });
    expect(rooms.state(code)).toMatchObject({ mayors: 2, votes: { voters: 1 } });
    // The old connection closing late must not throw the phone out again.
    rooms.disconnect(code, 's1');
    expect(rooms.state(code).mayors).toBe(2);
  });

  it('refuses bad votes and people who are not in the room', () => {
    const { rooms, code } = setupRoom();
    rooms.join(code, 's1', 'ohrid');
    expect(() => rooms.vote(code, 's1', { policies: 'masks' })).toThrow('bad_request');
    expect(() => rooms.vote(code, 's1', null)).toThrow('bad_request');
    expect(() => rooms.vote(code, 'stranger', { policies: [] })).toThrow('not_player');
    expect(() => rooms.checkHost(code, 'u-other')).toThrow('not_host');
  });

  it('plays to the end, ranks the cities and saves the game with its counts', async () => {
    const { rooms, code, store, updates } = setupRoom();
    rooms.join(code, 's1', 'ohrid');
    rooms.vote(code, 's1', { policies: ['masks'] });
    rooms.start(code);
    await days(180);
    const end = updates[updates.length - 1];
    expect(end.status).toBe('finished');
    expect(end.nextCount).toBeNull();
    expect(end.result?.cities).toHaveLength(20);
    expect(() => rooms.join(code, 's2', 'ohrid')).toThrow('refused_over');

    const record = await store.find(store.ids[0]);
    expect(record).toMatchObject({ mode: 'audience', status: 'finished', players: [{ userId: host.id, score: end.result!.score.score }] });
    // The votes from before the start count too, and then every 10 days.
    expect(record?.events.map((e) => e.day).slice(0, 3)).toEqual([0, 10, 20]);
    expect(record?.events[0]).toEqual({ day: 0, action: { type: 'count', voters: 1, on: ['masks'] } });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('closing a running game stops it and leaves nothing behind', async () => {
    const { rooms, code, store, closed } = setupRoom();
    rooms.join(code, 's1', 'ohrid');
    rooms.start(code);
    await days(5);
    rooms.close(code);
    expect(closed).toEqual([code]);
    expect(rooms.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    await days(1);
    expect(await store.find(store.ids[0])).toBeNull();
  });

  it('gives a host one room at a time and removes quiet rooms', () => {
    const { rooms, code, closed } = setupRoom();
    const second = rooms.create(host, setup);
    expect(closed).toEqual([code]);
    expect(rooms.size).toBe(1);
    rooms.sweep(Date.now() + 31 * 60 * 1000);
    expect(closed).toEqual([code, second]);
  });

  it('removes only rooms that are quiet for more than half an hour, and never a running game', () => {
    const { rooms, code } = setupRoom();
    const minutes = (n: number) => Date.now() + n * 60 * 1000;
    rooms.sweep(minutes(30));
    expect(rooms.size).toBe(1);
    rooms.join(code, 's1', 'ohrid');
    rooms.start(code);
    rooms.sweep(minutes(600));
    expect(rooms.size).toBe(1);
    rooms.stopAll();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('has a limited number of rooms, one for each host', () => {
    const { rooms } = setupRoom();
    for (let i = 1; i < MAX_AUDIENCE_ROOMS; i++) rooms.create({ ...host, id: `u-${i}` }, setup);
    expect(rooms.size).toBe(MAX_AUDIENCE_ROOMS);
    expect(() => rooms.create({ ...host, id: 'u-one-more' }, setup)).toThrow('too_many_rooms');
    // A host who already has one can still open a new one.
    expect(rooms.create(host, setup)).toMatch(/^[A-Z]{5}$/);
  });

  it('can not be started twice, and nobody votes after the end', async () => {
    const { rooms, code } = setupRoom();
    rooms.join(code, 's1', 'ohrid');
    rooms.start(code);
    await days(3);
    expect(() => rooms.start(code)).toThrow('running');
    expect(rooms.state(code).game?.day).toBe(3);
    await days(180);
    expect(() => rooms.vote(code, 's1', { policies: ['masks'] })).toThrow('refused_over');
  });

  it('tells the room when phones come and go before the start, and each piece of news once', async () => {
    const { rooms, code, updates } = setupRoom();
    const seat = rooms.join(code, 's1', 'ohrid');
    rooms.disconnect(code, 's1');
    expect(updates.map((u) => u.mayors)).toEqual([1, 0]);
    rooms.join(code, 's2', 'ohrid', seat.mayorId);
    expect(updates.at(-1)!.mayors).toBe(1);
    rooms.start(code);
    expect(updates.at(-1)!.news[0].type).toBe('outbreak_start');
    await days(1);
    expect(updates.at(-1)!.news.some((n) => n.type === 'outbreak_start')).toBe(false);
    rooms.stopAll();
  });

  it('a room closed before the database answered is not saved either', async () => {
    const { rooms, code, store } = setupRoom();
    const real = store.start.bind(store);
    vi.spyOn(store, 'start').mockImplementation(async (...args) => {
      await new Promise((resolve) => setTimeout(resolve, DAY_MS * 5));
      return real(...args);
    });
    rooms.join(code, 's1', 'ohrid');
    rooms.start(code);
    rooms.close(code);
    await days(10);
    expect(store.ids).toHaveLength(1);
    expect(await store.find(store.ids[0])).toBeNull();
  });

  it('has room for a limited number of phones', () => {
    const { rooms, code } = setupRoom();
    for (let i = 0; i < MAX_MAYORS; i++) rooms.join(code, `s${i}`, 'ohrid');
    expect(() => rooms.join(code, 'one-more', 'ohrid')).toThrow('full');
  });
});

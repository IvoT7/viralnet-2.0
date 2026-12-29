import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { io } from 'socket.io-client';
import { FakeSocket } from '../../../testing/fake-socket';
import { API_URL } from '../../core/api/api-url';
import { Auth } from '../../core/auth/auth';
import { type RoomState, VersusService } from './versus.service';

vi.mock('socket.io-client', () => ({ io: vi.fn() }));

const setup = { pathogenId: 'covid19', originCityId: 'skopje', difficulty: 'normal' as const };
const room = (change: Partial<RoomState> = {}) => ({ code: 'ABCDE', status: 'running', hostSide: 'ministry', news: [], ...change }) as RoomState;
const flush = () => new Promise((resolve) => setTimeout(resolve));

describe('VersusService (FR-11–13)', () => {
  let socket: FakeSocket;
  let service: VersusService;

  beforeEach(() => {
    socket = new FakeSocket();
    vi.mocked(io).mockReset().mockReturnValue(socket as never);
    TestBed.configureTestingModule({
      providers: [
        VersusService,
        { provide: API_URL, useValue: 'https://api.test/api' },
        { provide: Auth, useValue: { token: signal('my-token') } },
      ],
    });
    service = TestBed.inject(VersusService);
  });

  it('connects once, to the API without /api, and sends the login', async () => {
    expect(io).not.toHaveBeenCalled();
    socket.answers['create'] = { ok: true, code: 'ABCDE', side: 'virus' };
    socket.answers['start'] = { ok: true };
    await service.create(setup, 'virus');
    await service.start();
    expect(io).toHaveBeenCalledTimes(1);
    expect(io).toHaveBeenCalledWith('https://api.test/versus', expect.objectContaining({ auth: { token: 'my-token' } }));
    expect(socket.sent).toEqual([['create', { setup, side: 'virus', computer: false }], ['start']]);
    expect(service.side()).toBe('virus');
  });

  it('knows who the host is, and that a spectator has no side', async () => {
    socket.answers['join'] = { ok: true, side: 'ministry' };
    socket.answers['watch'] = { ok: true, side: null };
    await service.join('ABCDE', 'ministry');
    socket.arrive('state', room());
    expect(service.isHost()).toBe(true);
    await service.watch('ABCDE');
    expect(service.side()).toBeNull();
    expect(service.isHost()).toBe(false);
  });

  it('shows the newest news first and keeps the last 40', async () => {
    await service.start();
    const news = (from: number, count: number) =>
      Array.from({ length: count }, (_, i) => ({ day: from + i, type: 'first_case' })) as RoomState['news'];
    socket.arrive('state', room({ news: news(0, 30) }));
    socket.arrive('state', room({ news: news(30, 30) }));
    expect(service.news()).toHaveLength(40);
    expect(service.news()[0].day).toBe(59);
    expect(new Set(service.news().map((n) => n.id)).size).toBe(40);
  });

  it('says "server" when there is no answer, and changes nothing', async () => {
    expect(await service.join('ABCDE')).toEqual({ ok: false, error: 'server' });
    expect(service.side()).toBeNull();
  });

  describe('after a lost connection', () => {
    beforeEach(async () => {
      socket.answers['join'] = { ok: true, side: 'virus' };
      await service.join('ABCDE');
      socket.arrive('connect');
      socket.arrive('state', room());
      socket.arrive('disconnect');
      expect(service.connected()).toBe(false);
      socket.sent.length = 0;
    });

    it('takes its seat again by itself', async () => {
      socket.arrive('connect');
      await flush();
      expect(socket.sent).toEqual([['join', { code: 'ABCDE' }]]);
      expect(service.connected()).toBe(true);
      expect(service.lost()).toBe(false);
      expect(service.state()).not.toBeNull();
    });

    it('says the game is lost when the room is gone', async () => {
      socket.answers['join'] = { ok: false, error: 'not_found' };
      socket.arrive('connect');
      await flush();
      expect(service.lost()).toBe(true);
      expect(service.state()).toBeNull();
      expect(service.side()).toBeNull();
    });

    it('keeps the game when only the answer is missing', async () => {
      delete socket.answers['join'];
      socket.arrive('connect');
      await flush();
      expect(service.lost()).toBe(false);
      expect(service.state()).not.toBeNull();
    });
  });

  it('forgets the room on leave and disconnects with the page', async () => {
    socket.answers['join'] = { ok: true, side: 'virus' };
    await service.join('ABCDE');
    socket.arrive('state', room());
    await service.act({ type: 'mutate', kind: 'deadly' });
    await service.leave();
    expect(socket.sent.slice(-2)).toEqual([['act', { type: 'mutate', kind: 'deadly' }], ['leave']]);
    expect(service.state()).toBeNull();
    TestBed.resetTestingModule();
    expect(socket.disconnected).toBe(true);
  });
});

import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { io } from 'socket.io-client';
import { FakeSocket } from '../../../testing/fake-socket';
import { API_URL } from '../../core/api/api-url';
import { Auth } from '../../core/auth/auth';
import { AudienceService, type AudienceState } from './audience.service';

vi.mock('socket.io-client', () => ({ io: vi.fn() }));

const setup = { pathogenId: 'covid19', originCityId: 'skopje', difficulty: 'normal' as const };
const state = { code: 'ABCDE', status: 'running', news: [] } as unknown as AudienceState;
const flush = () => new Promise((resolve) => setTimeout(resolve));

describe('AudienceService', () => {
  let socket: FakeSocket;
  let service: AudienceService;
  const token = signal<string | null>('my-token');

  beforeEach(() => {
    localStorage.clear();
    token.set('my-token');
    socket = new FakeSocket();
    vi.mocked(io).mockReset().mockReturnValue(socket as never);
    TestBed.configureTestingModule({
      providers: [
        AudienceService,
        { provide: API_URL, useValue: 'https://api.test/api' },
        { provide: Auth, useValue: { token } },
      ],
    });
    service = TestBed.inject(AudienceService);
  });

  describe('big screen', () => {
    it('opens the same room again after a reload', async () => {
      socket.answers['create'] = { ok: true, code: 'ABCDE' };
      await service.create(setup);
      expect(localStorage.getItem('viralnet.audience.host')).toBe('ABCDE');

      socket.answers['host'] = { ok: true };
      await service.resumeHost();
      expect(socket.sent.at(-1)).toEqual(['host', { code: 'ABCDE' }]);
    });

    it('forgets a room that is gone, but not when the server only sleeps', async () => {
      localStorage.setItem('viralnet.audience.host', 'ABCDE');
      await service.resumeHost();
      expect(localStorage.getItem('viralnet.audience.host')).toBe('ABCDE');
      socket.answers['host'] = { ok: false, error: 'not_found' };
      await service.resumeHost();
      expect(localStorage.getItem('viralnet.audience.host')).toBeNull();
    });

    it('does not ask for a room without a login', async () => {
      localStorage.setItem('viralnet.audience.host', 'ABCDE');
      token.set(null);
      await service.resumeHost();
      expect(io).not.toHaveBeenCalled();
    });

    it('closing ends the room and clears the screen', async () => {
      socket.answers['create'] = { ok: true, code: 'ABCDE' };
      socket.answers['close'] = { ok: true };
      await service.create(setup);
      socket.arrive('state', { ...state, news: [{ day: 1, type: 'first_case' }] });
      expect(service.news()).toHaveLength(1);
      await service.close();
      expect(socket.sent.at(-1)).toEqual(['close']);
      expect(service.state()).toBeNull();
      expect(service.news()).toEqual([]);
      expect(localStorage.getItem('viralnet.audience.host')).toBeNull();
    });
  });

  describe('phone', () => {
    beforeEach(async () => {
      socket.answers['join'] = { ok: true, code: 'ABCDE', mayorId: 'm1', cityId: 'ohrid', ballot: null };
      await service.join('ABCDE', 'ohrid', null);
    });

    it('remembers the mayor for this room only', () => {
      expect(service.storedMayor('ABCDE')).toBe('m1');
      expect(service.storedMayor('OTHER')).toBeNull();
      localStorage.setItem('viralnet.audience.mayor', '{broken');
      expect(service.storedMayor('ABCDE')).toBeNull();
    });

    it('is the same mayor again after the screen was locked', async () => {
      socket.arrive('disconnect');
      expect(service.connected()).toBe(false);
      socket.arrive('connect');
      await flush();
      expect(service.connected()).toBe(true);
      expect(socket.sent.at(-1)).toEqual(['join', { code: 'ABCDE', cityId: 'ohrid', mayorId: 'm1' }]);
      expect(service.closed()).toBe(false);
    });

    it('sees that the room is gone, by the message or after a reconnect', async () => {
      socket.answers['join'] = { ok: false, error: 'not_found' };
      socket.arrive('connect');
      await flush();
      expect(service.closed()).toBe(true);

      service.closed.set(false);
      socket.arrive('closed');
      expect(service.closed()).toBe(true);
      const sent = socket.sent.length;
      socket.arrive('connect');
      expect(socket.sent).toHaveLength(sent);
    });

    it('sends the whole ballot', async () => {
      socket.answers['vote'] = { ok: true };
      expect(await service.vote(['masks', 'testing'])).toEqual({ ok: true });
      expect(socket.sent.at(-1)).toEqual(['vote', { policies: ['masks', 'testing'] }]);
    });
  });

  it('keeps the last 20 news and disconnects with the page', async () => {
    await service.look('ABCDE');
    const news = Array.from({ length: 25 }, (_, day) => ({ day, type: 'first_case' }));
    socket.arrive('state', { ...state, news });
    expect(service.news().map((n) => n.day)).toEqual(Array.from({ length: 20 }, (_, i) => 24 - i));
    TestBed.resetTestingModule();
    expect(socket.disconnected).toBe(true);
  });
});

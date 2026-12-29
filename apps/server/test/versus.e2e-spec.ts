import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import { PATHOGEN_STORE, type PathogenStore } from './../src/admin/pathogen.store.js';
import { AppModule } from './../src/app.module.js';
import { configureHttp } from './../src/http-setup.js';
import type { RoomState } from './../src/multiplayer/rooms.js';

/**
 * Virus vs Ministry over real sockets: two players and a guest spectator, against the API on a
 * free port. VERSUS_DAY_MS=5 makes a whole game take about a second.
 */
describe('Virus vs Ministry over Socket.IO (e2e, FR-11–13)', () => {
  let app: INestApplication;
  let url: string;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    process.env['VERSUS_DAY_MS'] = '5';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureHttp(app as NestExpressApplication);
    await app.listen(0);
    const { port } = app.getHttpServer().address() as AddressInfo;
    url = `http://localhost:${port}`;
  });

  afterAll(async () => {
    for (const s of sockets) s.disconnect();
    await app.close();
    delete process.env['VERSUS_DAY_MS'];
  });

  const register = async (email: string, displayName: string) =>
    (await request(app.getHttpServer()).post('/api/auth/register').send({ email, password: 'password123', displayName }).expect(201))
      .body.token as string;

  const connect = (token?: string) =>
    new Promise<Socket>((resolve, reject) => {
      const socket = io(`${url}/versus`, { auth: token ? { token } : {}, transports: ['websocket'] });
      sockets.push(socket);
      socket.on('connect', () => resolve(socket));
      socket.on('connect_error', reject);
    });

  /** Resolves with the first state that passes the check. */
  const waitFor = (socket: Socket, check: (s: RoomState) => boolean) =>
    new Promise<RoomState>((resolve) => {
      const listener = (s: RoomState) => {
        if (check(s)) {
          socket.off('state', listener);
          resolve(s);
        }
      };
      socket.on('state', listener);
    });

  it('plays a whole game: lobby, moves, spectators and the result', async () => {
    const anaToken = await register('ana@versus.test', 'Ана');
    const ana = await connect(anaToken);
    const boris = await connect(await register('boris@versus.test', 'Борис'));
    const guest = await connect();

    expect(await guest.emitWithAck('create', { setup: {}, side: 'virus' })).toEqual({ ok: false, error: 'login' });
    expect(await ana.emitWithAck('create', { setup: { pathogenId: 'zombie' }, side: 'ministry' })).toEqual({ ok: false, error: 'bad_request' });

    const created = await ana.emitWithAck('create', {
      setup: { pathogenId: 'covid19', originCityId: 'skopje', difficulty: 'normal' },
      side: 'ministry',
    });
    expect(created).toMatchObject({ ok: true, side: 'ministry' });
    const code = created.code as string;

    expect(await boris.emitWithAck('join', { code: code.toLowerCase() })).toMatchObject({ ok: true, side: 'virus' });
    const watching = waitFor(guest, (s) => s.status === 'lobby');
    expect(await guest.emitWithAck('watch', { code })).toMatchObject({ ok: true, side: null });
    expect((await watching).seats).toEqual({ ministry: { name: 'Ана', connected: true }, virus: { name: 'Борис', connected: true } });
    expect(await guest.emitWithAck('act', { type: 'policy', policyId: 'masks' })).toEqual({ ok: false, error: 'not_player' });

    expect(await boris.emitWithAck('start')).toEqual({ ok: false, error: 'not_host' });
    const finished = waitFor(guest, (s) => s.status === 'finished');
    expect(await ana.emitWithAck('start')).toEqual({ ok: true });
    expect(await ana.emitWithAck('act', { type: 'policy', policyId: 'masks' })).toEqual({ ok: true });
    expect(await boris.emitWithAck('act', { type: 'outbreak', cityId: 'ohrid' })).toEqual({ ok: true });
    expect(await boris.emitWithAck('act', { type: 'policy', policyId: 'masks' })).toEqual({ ok: false, error: 'bad_request' });

    const end = await finished;
    expect(end.game?.day).toBe(180);
    expect(end.result!.ministry + end.result!.virus).toBe(1000);
    expect(end.history.map((h) => `${h.name}:${h.action.type}`)).toEqual(['Борис:outbreak', 'Ана:policy']);
    expect(end.spectators).toBe(1);

    // The game is on the profile of its players.
    const mine = await request(app.getHttpServer()).get('/api/multiplayer/mine').set('Authorization', `Bearer ${anaToken}`).expect(200);
    expect(mine.body).toHaveLength(1);
    expect(mine.body[0]).toMatchObject({
      mode: 'versus',
      side: 'ministry',
      opponent: 'Борис',
      score: end.result!.ministry,
      won: end.result!.winner === 'ministry',
    });
    await request(app.getHttpServer()).get('/api/multiplayer/mine').expect(401);
  }, 30_000);

  it('lets a guest play a whole game against the computer', async () => {
    const guest = await connect();
    const setup = { pathogenId: 'covid19', originCityId: 'skopje', difficulty: 'hard' };
    const finished = waitFor(guest, (s) => s.status === 'finished');
    expect(await guest.emitWithAck('create', { setup, side: 'ministry', computer: true })).toMatchObject({ ok: true, side: 'ministry' });
    expect(await guest.emitWithAck('act', { type: 'policy', policyId: 'masks' })).toEqual({ ok: true });
    const end = await finished;
    expect(end).toMatchObject({ computer: 'virus', seats: { ministry: { name: '' }, virus: { name: '' } } });
    expect(end.history.some((h) => h.side === 'virus')).toBe(true);
    expect(end.result!.ministry + end.result!.virus).toBe(1000);
  }, 30_000);

  it('tells you when a room does not exist', async () => {
    const guest = await connect();
    expect(await guest.emitWithAck('watch', { code: 'ZZZZZ' })).toEqual({ ok: false, error: 'not_found' });
  });

  it('opens a room with a disease an admin added', async () => {
    const diseases = app.get<PathogenStore>(PATHOGEN_STORE);
    const zombie = await diseases.create('custom-zombie', { name: 'Zombie flu', beta: 0.6, incubationDays: 3, infectiousDays: 5, mortalityRate: 0.05 });
    const vesna = await connect(await register('vesna@versus.test', 'Весна'));
    const setup = { pathogenId: 'custom-zombie', originCityId: 'skopje', difficulty: 'normal' };

    const state = waitFor(vesna, () => true);
    expect(await vesna.emitWithAck('create', { setup, side: 'virus' })).toMatchObject({ ok: true, side: 'virus' });
    expect((await state).disease).toEqual({ mk: 'Zombie flu', en: 'Zombie flu' });

    await diseases.delete(zombie.id);
    expect(await vesna.emitWithAck('create', { setup, side: 'virus' })).toEqual({ ok: false, error: 'bad_request' });
  });
});

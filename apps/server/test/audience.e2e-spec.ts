import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configureHttp } from './../src/http-setup.js';
import type { AudienceState } from './../src/multiplayer/audience.js';

/** Audience mode over real sockets: a host and a room full of phones, with days of a few ms. */
describe('Audience mode over Socket.IO (e2e)', () => {
  let app: INestApplication;
  let url: string;
  let token: string;
  const sockets: Socket[] = [];
  const setup = { pathogenId: 'covid19', originCityId: 'skopje', difficulty: 'normal' };

  beforeAll(async () => {
    process.env['AUDIENCE_DAY_MS'] = '5';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureHttp(app as NestExpressApplication);
    await app.listen(0);
    url = `http://localhost:${(app.getHttpServer().address() as AddressInfo).port}`;
    const account = { email: 'host@audience.test', password: 'password123', displayName: 'Ана' };
    token = (await request(app.getHttpServer()).post('/api/auth/register').send(account).expect(201)).body.token as string;
  });

  afterAll(async () => {
    for (const s of sockets) s.disconnect();
    await app.close();
    delete process.env['AUDIENCE_DAY_MS'];
  });

  const connect = (auth: { token?: string } = {}) => {
    const socket = io(`${url}/audience`, { auth, transports: ['websocket'], forceNew: true });
    sockets.push(socket);
    return socket;
  };
  const waitFor = (socket: Socket, check: (s: AudienceState) => boolean) =>
    new Promise<AudienceState>((resolve) => socket.on('state', (s: AudienceState) => check(s) && resolve(s)));

  it('30 phones play a whole game without an account', async () => {
    const host = connect({ token });
    // Sent before the socket is even connected, like the page does.
    const { ok, code } = await host.emitWithAck('create', { setup });
    expect(ok).toBe(true);

    const phones = Array.from({ length: 30 }, () => connect());
    const joined = await Promise.all(phones.map((p, i) => p.emitWithAck('join', { code, cityId: i % 2 ? 'ohrid' : 'bitola' })));
    expect(new Set(joined.map((j) => j.mayorId)).size).toBe(30);
    await Promise.all(phones.map((p, i) => p.emitWithAck('vote', { policies: i < 20 ? ['masks', 'campaign'] : ['lockdown'] })));

    expect(await phones[0].emitWithAck('start')).toEqual({ ok: false, error: 'login' });
    const running = waitFor(phones[3], (s) => s.status === 'running' && s.game!.day > 0);
    const finished = waitFor(phones[7], (s) => s.status === 'finished');
    expect(await host.emitWithAck('start')).toEqual({ ok: true });

    const live = await running;
    expect(live).toMatchObject({ mayors: 30, votes: { voters: 30 }, cityMayors: { ohrid: 15, bitola: 15 } });
    expect(live.game?.active).toMatchObject({ masks: true, campaign: true, lockdown: false });
    const end = await finished;
    expect(end.result?.cities).toHaveLength(20);
    expect(end.result?.score.score).toBeGreaterThan(0);
  }, 30_000);

  it('the big screen comes back after a reload, and closing tells the phones', async () => {
    const host = connect({ token });
    const { code } = await host.emitWithAck('create', { setup });
    const phone = connect();
    await phone.emitWithAck('join', { code, cityId: 'debar' });
    host.disconnect();

    const again = connect({ token });
    expect(await again.emitWithAck('host', { code })).toMatchObject({ ok: true, code });
    expect(await connect().emitWithAck('host', { code })).toEqual({ ok: false, error: 'login' });
    const closed = new Promise((resolve) => phone.on('closed', () => resolve(true)));
    expect(await again.emitWithAck('close')).toEqual({ ok: true });
    expect(await closed).toBe(true);
    expect(await phone.emitWithAck('look', { code })).toEqual({ ok: false, error: 'not_found' });
  });
});

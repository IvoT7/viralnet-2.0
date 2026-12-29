import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import fc from 'fast-check';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { AppModule } from './../src/app.module.js';
import { configureHttp } from './../src/http-setup.js';

interface Answer {
  ok: boolean;
  error?: string;
}

/** What a stranger can and can't do on the two game connections. */
describe.each([
  { namespace: 'versus', events: ['create', 'join', 'watch', 'start', 'act'], needLogin: ['create'] },
  { namespace: 'audience', events: ['create', 'host', 'look', 'join', 'vote', 'start', 'close'], needLogin: ['create'] },
])('Security of the /$namespace sockets (e2e)', ({ namespace, events, needLogin }) => {
  let app: NestExpressApplication;
  let url: string;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureHttp(app);
    await app.listen(0);
    url = `http://localhost:${(app.getHttpServer().address() as AddressInfo).port}/${namespace}`;
  });
  afterEach(() => sockets.splice(0).forEach((s) => s.disconnect()));
  afterAll(() => app.close());

  const connect = (auth: { token?: string } = {}) => {
    const socket = io(url, { auth, transports: ['websocket'], forceNew: true, reconnection: false });
    sockets.push(socket);
    return socket;
  };
  /** Fails after 3 seconds, so a message without an answer is a failed test and not a test that hangs. */
  const send = (socket: Socket, event: string, body?: unknown) =>
    socket.timeout(3000).emitWithAck(event, body) as Promise<Answer>;

  it.each(needLogin)('a guest can not send "%s", and neither can a broken token', async (event) => {
    expect(await send(connect(), event, {})).toEqual({ ok: false, error: 'login' });
    expect(await send(connect({ token: 'broken.token.here' }), event, {})).toEqual({ ok: false, error: 'login' });
  });

  it('answers any message with an error the page knows, never with a crash', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(...events), fc.jsonValue(), async (event, body) => {
        // A new connection each time, or the flood limit would answer.
        const socket = connect();
        const answer = await send(socket, event, body);
        socket.disconnect();
        expect(answer.ok).toBe(false);
        // "server" would mean an error nobody expected.
        expect(answer.error, `${event} ${JSON.stringify(body)}`).not.toBe('server');
      }),
      { numRuns: 60 },
    );
  });

  it('stops somebody who floods it, but not the others', async () => {
    const [loud, quiet] = [connect(), connect()];
    const answers = await Promise.all(Array.from({ length: 30 }, () => send(loud, 'join', { code: 'ZZZZZ' })));
    expect(answers.filter((a) => a.error === 'too_many')).toHaveLength(10);
    expect((await send(quiet, 'join', { code: 'ZZZZZ' })).error).not.toBe('too_many');
  });
});

import { Logger } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import type { Socket } from 'socket.io';
import type { UserStore } from '../users/user.store.js';
import { answer, greet, needUser } from './socket-common.js';

const logger = new Logger('test');
const jwt = { verifyAsync: async () => ({ sub: 'u1' }) } as unknown as JwtService;
const makeClient = () => ({ connected: true, data: {}, handshake: { auth: { token: 'x' } } }) as unknown as Socket;

/** A database that needs a moment, like Neon when it wakes up. */
function slowUsers() {
  let reply = () => undefined as void;
  const users = {
    findById: () => new Promise((resolve) => (reply = () => resolve({ id: 'u1', displayName: 'Ana', tokenVersion: 0 }))),
  } as unknown as UserStore;
  return { users, reply: () => reply() };
}

describe('game sockets', () => {
  it('a message that arrives before the login is checked waits for it', async () => {
    const client = makeClient();
    const db = slowUsers();
    void greet(client, jwt, db.users);
    const ack = answer(client, logger, (user) => ({ ok: true, name: needUser(user).displayName }));
    await Promise.resolve();
    db.reply();
    expect(await ack).toEqual({ ok: true, name: 'Ana' });
  });

  it('does nothing for a socket that left while it waited', async () => {
    const client = makeClient();
    const db = slowUsers();
    void greet(client, jwt, db.users);
    const run = vi.fn(() => ({ ok: true as const }));
    const ack = answer(client, logger, run);
    await Promise.resolve();
    (client as { connected: boolean }).connected = false;
    db.reply();
    expect(await ack).toEqual({ ok: false, error: 'server' });
    expect(run).not.toHaveBeenCalled();
  });

  it('stops a socket that sends too many messages', async () => {
    const client = makeClient();
    (client.handshake as { auth: object }).auth = {};
    await greet(client, jwt, slowUsers().users);
    const acks = [];
    for (let i = 0; i < 21; i++) acks.push(await answer(client, logger, () => ({ ok: true })));
    expect(acks[19]).toEqual({ ok: true });
    expect(acks[20]).toEqual({ ok: false, error: 'too_many' });
  });
});

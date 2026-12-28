import type { Logger } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import type { Pathogen } from '@viralnet/engine';
import type { Socket } from 'socket.io';
import { type PathogenStore, playablePathogens } from '../admin/pathogen.store.js';
import { accountOf } from '../auth/session.js';
import { corsOrigins } from '../http-setup.js';
import type { UserStore } from '../users/user.store.js';
import { RoomError, type RoomUser } from './rooms.js';

/** What the two game gateways (/versus and /audience) share: login, the flood limit and answers. */
export type Ack = { ok: true; [key: string]: unknown } | { ok: false; error: string };

export interface SocketData {
  user?: RoomUser;
  code?: string;
  /** Resolves when the login from the handshake has been checked. */
  ready: Promise<void>;
  /** Messages in the current window, for a simple flood limit. */
  messages: number[];
}

/** Same websites as the REST API (localhost + CORS_ORIGINS), checked when a socket connects. */
export const gatewayCors = {
  origin: (origin: string | undefined, done: (err: Error | null, ok?: boolean) => void) => done(null, originAllowed(origin)),
};

function originAllowed(origin: string | undefined): boolean {
  if (!origin) return true;
  return corsOrigins().some((o) => (typeof o === 'string' ? o === origin : o.test(origin)));
}

export function codeOf(value: unknown): string {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

/** At most this many messages per socket in FLOOD_WINDOW_MS; a player sends a few per minute. */
const FLOOD_LIMIT = 20;
const FLOOD_WINDOW_MS = 5000;

/**
 * Prepares a new socket and checks its login. The check may ask the database, and the browser's
 * first message can arrive before the answer, so `answer` below waits for it.
 */
export function greet(client: Socket, jwt: JwtService, users: UserStore): Promise<void> {
  const data: SocketData = { messages: [], ready: Promise.resolve() };
  client.data = data;
  data.ready = loadUser(client, jwt, users).then((user) => {
    data.user = user;
  });
  return data.ready;
}

async function loadUser(client: Socket, jwt: JwtService, users: UserStore): Promise<RoomUser | undefined> {
  const token = (client.handshake.auth as { token?: unknown } | undefined)?.token;
  if (typeof token !== 'string' || !token) return undefined;
  try {
    const user = await accountOf(token, jwt, users);
    return user ? { id: user.id, displayName: user.displayName } : undefined;
  } catch {
    // The database didn't answer: the socket can still do what a guest can.
    return undefined;
  }
}

/** Runs one message and turns the result (or a RoomError) into the answer for the browser. */
export async function answer(client: Socket, logger: Logger, run: (user: RoomUser | undefined) => Ack | Promise<Ack>): Promise<Ack> {
  const data = client.data as SocketData;
  const now = Date.now();
  data.messages = data.messages.filter((t) => now - t < FLOOD_WINDOW_MS);
  if (data.messages.length >= FLOOD_LIMIT) return { ok: false, error: 'too_many' };
  data.messages.push(now);
  await data.ready;
  // It went away while we waited: don't give a seat to nobody.
  if (!client.connected) return { ok: false, error: 'server' };
  try {
    return await run(data.user);
  } catch (error) {
    if (error instanceof RoomError) return { ok: false, error: error.code };
    logger.error(String(error));
    return { ok: false, error: 'server' };
  }
}

/** Every disease a host may choose. Asks the database, so it checks again that the browser is still there. */
export async function pathogensFor(client: Socket, store: PathogenStore): Promise<Pathogen[]> {
  const pathogens = await playablePathogens(store);
  if (!client.connected) throw new RoomError('not_ready');
  return pathogens;
}

export function needUser(user: RoomUser | undefined): RoomUser {
  if (!user) throw new RoomError('login');
  return user;
}

/** The account, or a guest who is only known by this connection. */
export function playerOf(client: Socket): RoomUser {
  return (client.data as SocketData).user ?? { id: `guest:${client.id}`, displayName: '', guest: true };
}

export function roomOf(client: Socket): string {
  const code = (client.data as SocketData).code;
  if (!code) throw new RoomError('not_found');
  return code;
}

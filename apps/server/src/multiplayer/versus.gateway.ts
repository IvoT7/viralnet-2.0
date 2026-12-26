import { Inject, Logger, type OnModuleDestroy } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import type { JwtPayload } from '../auth/auth-user.js';
import { corsOrigins } from '../http-setup.js';
import { USER_STORE, type UserStore } from '../users/user.store.js';
import { RoomError, RoomManager, type RoomUser } from './rooms.js';

type Ack = { ok: true; [key: string]: unknown } | { ok: false; error: string };

interface SocketData {
  user?: RoomUser;
  code?: string;
  /** Messages in the current window, for a simple flood limit. */
  messages: number[];
}

/** Same websites as the REST API (localhost + CORS_ORIGINS), checked when a socket connects. */
function originAllowed(origin: string | undefined): boolean {
  if (!origin) return true;
  return corsOrigins().some((o) => (typeof o === 'string' ? o === origin : o.test(origin)));
}

function codeOf(value: unknown): string {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

/** At most this many messages per socket in FLOOD_WINDOW_MS; a player sends a few per minute. */
const FLOOD_LIMIT = 20;
const FLOOD_WINDOW_MS = 5000;

/**
 * Virus vs Ministry over Socket.IO (FR-11–13), namespace /versus.
 * The browser sends its JWT in the handshake (`auth: { token }`). Playing needs a login;
 * watching does not. Every message is answered with { ok, … } or { ok: false, error }.
 */
@WebSocketGateway({
  namespace: '/versus',
  cors: { origin: (origin: string | undefined, done: (err: Error | null, ok?: boolean) => void) => done(null, originAllowed(origin)) },
})
export class VersusGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy {
  @WebSocketServer() private readonly server!: Namespace;
  private readonly logger = new Logger('Versus');
  private sweeper: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly rooms: RoomManager,
    private readonly jwt: JwtService,
    @Inject(USER_STORE) private readonly users: UserStore,
  ) {}

  afterInit(): void {
    this.rooms.onUpdate((code, state) => this.server.to(code).emit('state', state));
    this.sweeper = setInterval(() => this.rooms.sweep(), 5 * 60 * 1000);
    this.sweeper.unref?.();
  }

  onModuleDestroy(): void {
    if (this.sweeper) clearInterval(this.sweeper);
    this.rooms.stopAll();
  }

  async handleConnection(client: Socket): Promise<void> {
    const data: SocketData = { messages: [] };
    client.data = data;
    const token = (client.handshake.auth as { token?: unknown } | undefined)?.token;
    if (typeof token !== 'string' || !token) return;
    try {
      const payload = await this.jwt.verifyAsync<JwtPayload>(token);
      const user = await this.users.findById(payload.sub);
      if (user) data.user = { id: user.id, displayName: user.displayName };
    } catch {
      // An old or broken token: the socket can still watch, like a guest.
    }
  }

  handleDisconnect(client: Socket): void {
    const data = client.data as SocketData;
    if (data.code) this.rooms.disconnect(data.code, client.id, data.user?.id);
  }

  @SubscribeMessage('create')
  create(@ConnectedSocket() client: Socket, @MessageBody() body: { setup?: unknown; side?: unknown }): Ack {
    return this.handle(client, (user) => {
      const code = this.rooms.create(this.needUser(user), body?.setup, body?.side);
      return this.enter(client, code, { side: this.rooms.sideOf(code, user!.id) });
    });
  }

  @SubscribeMessage('join')
  join(@ConnectedSocket() client: Socket, @MessageBody() body: { code?: unknown; side?: unknown }): Ack {
    return this.handle(client, (user) => {
      const code = codeOf(body?.code);
      const side = this.rooms.join(code, this.needUser(user), body?.side);
      return this.enter(client, code, { side });
    });
  }

  @SubscribeMessage('watch')
  watch(@ConnectedSocket() client: Socket, @MessageBody() body: { code?: unknown }): Ack {
    return this.handle(client, () => {
      const code = codeOf(body?.code);
      this.rooms.watch(code, client.id);
      return this.enter(client, code, { side: null });
    });
  }

  @SubscribeMessage('start')
  start(@ConnectedSocket() client: Socket): Ack {
    return this.handle(client, (user) => {
      this.rooms.start(this.room(client), this.needUser(user).id);
      return { ok: true };
    });
  }

  @SubscribeMessage('act')
  act(@ConnectedSocket() client: Socket, @MessageBody() body: unknown): Ack {
    return this.handle(client, (user) => {
      this.rooms.act(this.room(client), this.needUser(user).id, body);
      return { ok: true };
    });
  }

  @SubscribeMessage('leave')
  leave(@ConnectedSocket() client: Socket): Ack {
    const data = client.data as SocketData;
    if (data.code) {
      void client.leave(data.code);
      this.rooms.disconnect(data.code, client.id, data.user?.id);
      data.code = undefined;
    }
    return { ok: true };
  }

  /** Joins the socket to the room's channel and sends it the current state. */
  private enter(client: Socket, code: string, extra: Record<string, unknown>): Ack {
    const data = client.data as SocketData;
    if (data.code && data.code !== code) {
      void client.leave(data.code);
      this.rooms.disconnect(data.code, client.id, data.user?.id);
    }
    data.code = code;
    void client.join(code);
    client.emit('state', this.rooms.state(code));
    return { ok: true, code, ...extra };
  }

  private handle(client: Socket, run: (user: RoomUser | undefined) => Ack): Ack {
    const data = client.data as SocketData;
    const now = Date.now();
    data.messages = data.messages.filter((t) => now - t < FLOOD_WINDOW_MS);
    if (data.messages.length >= FLOOD_LIMIT) return { ok: false, error: 'too_many' };
    data.messages.push(now);
    try {
      return run(data.user);
    } catch (error) {
      if (error instanceof RoomError) return { ok: false, error: error.code };
      this.logger.error(String(error));
      return { ok: false, error: 'server' };
    }
  }

  private needUser(user: RoomUser | undefined): RoomUser {
    if (!user) throw new RoomError('login');
    return user;
  }

  private room(client: Socket): string {
    const code = (client.data as SocketData).code;
    if (!code) throw new RoomError('not_found');
    return code;
  }
}

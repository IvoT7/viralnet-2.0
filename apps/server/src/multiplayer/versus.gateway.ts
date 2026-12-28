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
import { PATHOGEN_STORE, type PathogenStore } from '../admin/pathogen.store.js';
import { USER_STORE, type UserStore } from '../users/user.store.js';
import { RoomManager, type RoomUser } from './rooms.js';
import { type Ack, answer, codeOf, gatewayCors, greet, needUser, pathogensFor, playerOf, roomOf, type SocketData } from './socket-common.js';

/**
 * Virus vs Ministry over Socket.IO (FR-11–13), namespace /versus.
 * The browser sends its JWT in the handshake (`auth: { token }`). Playing needs a login;
 * watching and a game against the computer do not. Every message is answered with { ok, … } or { ok: false, error }.
 */
@WebSocketGateway({
  namespace: '/versus',
  cors: gatewayCors,
})
export class VersusGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy {
  @WebSocketServer() private readonly server!: Namespace;
  private readonly logger = new Logger('Versus');
  private sweeper: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly rooms: RoomManager,
    private readonly jwt: JwtService,
    @Inject(USER_STORE) private readonly users: UserStore,
    @Inject(PATHOGEN_STORE) private readonly pathogens: PathogenStore,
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

  handleConnection(client: Socket): Promise<void> {
    return greet(client, this.jwt, this.users);
  }

  handleDisconnect(client: Socket): void {
    const data = client.data as SocketData;
    if (data.code) this.rooms.disconnect(data.code, client.id, playerOf(client).id);
  }

  @SubscribeMessage('create')
  create(@ConnectedSocket() client: Socket, @MessageBody() body: { setup?: unknown; side?: unknown; computer?: unknown }): Promise<Ack> {
    return this.handle(client, async (user) => {
      const computer = body?.computer === true;
      const host = computer ? playerOf(client) : needUser(user);
      const code = this.rooms.create(host, body?.setup, body?.side, await pathogensFor(client, this.pathogens), computer);
      const ack = this.enter(client, code, { side: this.rooms.sideOf(code, host.id) });
      // Nobody to wait for.
      if (computer) this.rooms.start(code, host.id);
      return ack;
    });
  }

  @SubscribeMessage('join')
  join(@ConnectedSocket() client: Socket, @MessageBody() body: { code?: unknown; side?: unknown }): Promise<Ack> {
    return this.handle(client, (user) => {
      const code = codeOf(body?.code);
      const side = this.rooms.join(code, needUser(user), body?.side);
      return this.enter(client, code, { side });
    });
  }

  @SubscribeMessage('watch')
  watch(@ConnectedSocket() client: Socket, @MessageBody() body: { code?: unknown }): Promise<Ack> {
    return this.handle(client, () => {
      const code = codeOf(body?.code);
      this.rooms.watch(code, client.id);
      return this.enter(client, code, { side: null });
    });
  }

  @SubscribeMessage('start')
  start(@ConnectedSocket() client: Socket): Promise<Ack> {
    return this.handle(client, (user) => {
      this.rooms.start(roomOf(client), needUser(user).id);
      return { ok: true };
    });
  }

  @SubscribeMessage('act')
  act(@ConnectedSocket() client: Socket, @MessageBody() body: unknown): Promise<Ack> {
    return this.handle(client, () => {
      this.rooms.act(roomOf(client), playerOf(client).id, body);
      return { ok: true };
    });
  }

  @SubscribeMessage('leave')
  leave(@ConnectedSocket() client: Socket): Ack {
    const data = client.data as SocketData;
    if (data.code) {
      void client.leave(data.code);
      this.rooms.disconnect(data.code, client.id, playerOf(client).id);
      data.code = undefined;
    }
    return { ok: true };
  }

  /** Joins the socket to the room's channel and sends it the current state. */
  private enter(client: Socket, code: string, extra: Record<string, unknown>): Ack {
    const data = client.data as SocketData;
    if (data.code && data.code !== code) {
      void client.leave(data.code);
      this.rooms.disconnect(data.code, client.id, playerOf(client).id);
    }
    data.code = code;
    void client.join(code);
    client.emit('state', this.rooms.state(code));
    return { ok: true, code, ...extra };
  }

  private handle(client: Socket, run: (user: RoomUser | undefined) => Ack | Promise<Ack>): Promise<Ack> {
    return answer(client, this.logger, run);
  }
}

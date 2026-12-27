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
import { AudienceManager } from './audience.js';
import type { RoomUser } from './rooms.js';
import { type Ack, answer, codeOf, gatewayCors, greet, needUser, pathogensFor, roomOf, type SocketData } from './socket-common.js';

/**
 * Audience mode over Socket.IO, namespace /audience. The big screen needs a login (create, host,
 * start, close); the phones don't (look, join, vote). Everyone in a room gets `state` after every
 * day, and `closed` when the host ends it.
 */
@WebSocketGateway({ namespace: '/audience', cors: gatewayCors })
export class AudienceGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy {
  @WebSocketServer() private readonly server!: Namespace;
  private readonly logger = new Logger('Audience');
  private sweeper: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly rooms: AudienceManager,
    private readonly jwt: JwtService,
    @Inject(USER_STORE) private readonly users: UserStore,
    @Inject(PATHOGEN_STORE) private readonly pathogens: PathogenStore,
  ) {}

  afterInit(): void {
    this.rooms.listen(
      (code, state) => this.server.to(code).emit('state', state),
      (code) => {
        this.server.to(code).emit('closed');
        this.server.in(code).socketsLeave(code);
      },
    );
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
    const { code } = client.data as SocketData;
    if (code) this.rooms.disconnect(code, client.id);
  }

  @SubscribeMessage('create')
  create(@ConnectedSocket() client: Socket, @MessageBody() body: { setup?: unknown }): Promise<Ack> {
    return this.handle(client, async (user) => {
      const host = needUser(user);
      return this.enter(client, this.rooms.create(host, body?.setup, await pathogensFor(client, this.pathogens)));
    });
  }

  /** The big screen again, after a reload or a lost connection. */
  @SubscribeMessage('host')
  host(@ConnectedSocket() client: Socket, @MessageBody() body: { code?: unknown }): Promise<Ack> {
    return this.handle(client, (user) => {
      const code = codeOf(body?.code);
      this.rooms.checkHost(code, needUser(user).id);
      return this.enter(client, code);
    });
  }

  @SubscribeMessage('look')
  look(@ConnectedSocket() client: Socket, @MessageBody() body: { code?: unknown }): Promise<Ack> {
    return this.handle(client, () => ({ ok: true, ...this.rooms.look(codeOf(body?.code)) }));
  }

  @SubscribeMessage('join')
  join(@ConnectedSocket() client: Socket, @MessageBody() body: { code?: unknown; cityId?: unknown; mayorId?: unknown }): Promise<Ack> {
    return this.handle(client, () => {
      const code = codeOf(body?.code);
      const seat = this.rooms.join(code, client.id, body?.cityId, body?.mayorId);
      return this.enter(client, code, { ...seat });
    });
  }

  @SubscribeMessage('vote')
  vote(@ConnectedSocket() client: Socket, @MessageBody() body: unknown): Promise<Ack> {
    return this.handle(client, () => ({ ok: true, ballot: this.rooms.vote(roomOf(client), client.id, body) }));
  }

  @SubscribeMessage('start')
  start(@ConnectedSocket() client: Socket): Promise<Ack> {
    return this.asHost(client, (code) => this.rooms.start(code));
  }

  @SubscribeMessage('close')
  close(@ConnectedSocket() client: Socket): Promise<Ack> {
    return this.asHost(client, (code) => this.rooms.close(code));
  }

  private asHost(client: Socket, run: (code: string) => void): Promise<Ack> {
    return this.handle(client, (user) => {
      const code = roomOf(client);
      this.rooms.checkHost(code, needUser(user).id);
      run(code);
      return { ok: true };
    });
  }

  /** Joins the socket to the room's channel and sends it the current state. */
  private enter(client: Socket, code: string, extra: Record<string, unknown> = {}): Ack {
    const data = client.data as SocketData;
    if (data.code && data.code !== code) {
      void client.leave(data.code);
      this.rooms.disconnect(data.code, client.id);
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

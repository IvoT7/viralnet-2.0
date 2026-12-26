import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import type { CityState, Difficulty, GameEvent, MutationKind, PolicyId, Side, VersusScore } from '@viralnet/engine';
import { io, type Socket } from 'socket.io-client';
import { API_URL } from '../../core/api/api-url';
import { Auth } from '../../core/auth/auth';

export interface RoomSetup {
  pathogenId: string;
  originCityId: string;
  difficulty: Difficulty;
}

export type VersusMove =
  | { type: 'policy'; policyId: PolicyId }
  | { type: 'outbreak'; cityId: string }
  | { type: 'mutate'; kind: MutationKind };

export interface HistoryEntry {
  day: number;
  side: Side;
  name: string;
  action: VersusMove;
  /** For a measure: switched on (true) or off (false). */
  on?: boolean;
}

/** What the server sends after every day and every move (apps/server/src/multiplayer/rooms.ts). */
export interface RoomState {
  code: string;
  status: 'lobby' | 'running' | 'finished';
  setup: RoomSetup;
  hostSide: Side | null;
  seats: Record<Side, { name: string; connected: boolean } | null>;
  spectators: number;
  game: null | {
    day: number;
    maxDays: number;
    budget: number;
    startBudget: number;
    trust: number;
    compliance: number;
    dailyCost: number;
    active: Record<PolicyId, boolean>;
    virusPoints: number;
    variants: { day: number; kind: MutationKind; cityId: string; lostProtection: number }[];
    r0: number;
    ifr: number;
    endReason: string | null;
    totals: { S: number; E: number; I: number; R: number; D: number; V: number; population: number; cumulativeInfected: number };
    cities: Omit<CityState, 'history'>[];
  };
  news: GameEvent[];
  history: HistoryEntry[];
  result: VersusScore | null;
}

export type Ack = { ok: true; code?: string; side?: Side | null } | { ok: false; error: string };

/**
 * One Virus vs Ministry connection (FR-11–13), provided by the multiplayer page. The server runs
 * the game; this service only sends moves and turns the server's updates into signals.
 */
@Injectable()
export class VersusService {
  private readonly apiUrl = inject(API_URL);
  private readonly auth = inject(Auth);
  private socket: Socket | null = null;

  /** False when the site has no API (multiplayer needs the server). */
  readonly enabled = this.apiUrl !== '';
  readonly connected = signal(false);
  readonly state = signal<RoomState | null>(null);
  /** Your seat, or null when you watch. */
  readonly side = signal<Side | null>(null);
  /** News items so far, newest first (the server sends only the new ones each time). */
  readonly news = signal<(GameEvent & { id: number })[]>([]);
  readonly isHost = computed(() => {
    const s = this.state();
    return !!s && s.hostSide !== null && s.hostSide === this.side();
  });
  private newsId = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.disconnect());
  }

  /** The API's address without /api, where Socket.IO listens. */
  private get origin(): string {
    return this.apiUrl.replace(/\/api\/?$/, '');
  }

  private connect(): Socket {
    if (this.socket) return this.socket;
    const socket = io(`${this.origin}/versus`, {
      auth: { token: this.auth.token() ?? undefined },
      transports: ['websocket', 'polling'],
    });
    socket.on('connect', () => this.connected.set(true));
    socket.on('disconnect', () => this.connected.set(false));
    socket.on('state', (state: RoomState) => {
      if (state.news.length) {
        const items = state.news.map((e) => ({ ...e, id: this.newsId++ })).reverse();
        this.news.update((list) => [...items, ...list].slice(0, 40));
      }
      this.state.set(state);
    });
    this.socket = socket;
    return socket;
  }

  private send(event: string, body?: unknown): Promise<Ack> {
    const socket = this.connect();
    return (body === undefined ? socket.timeout(15_000).emitWithAck(event) : socket.timeout(15_000).emitWithAck(event, body)).catch(
      () => ({ ok: false, error: 'server' }) as Ack,
    );
  }

  async create(setup: RoomSetup, side: Side): Promise<Ack> {
    const ack = await this.send('create', { setup, side });
    if (ack.ok) this.side.set(ack.side ?? side);
    return ack;
  }

  async join(code: string, side?: Side): Promise<Ack> {
    const ack = await this.send('join', side ? { code, side } : { code });
    if (ack.ok) this.side.set(ack.side ?? null);
    return ack;
  }

  async watch(code: string): Promise<Ack> {
    const ack = await this.send('watch', { code });
    if (ack.ok) this.side.set(null);
    return ack;
  }

  start(): Promise<Ack> {
    return this.send('start');
  }

  act(move: VersusMove): Promise<Ack> {
    return this.send('act', move);
  }

  async leave(): Promise<void> {
    if (this.socket) await this.send('leave');
    this.state.set(null);
    this.side.set(null);
    this.news.set([]);
  }

  private disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
  }
}

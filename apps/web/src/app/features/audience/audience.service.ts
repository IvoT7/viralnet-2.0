import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import type { CityRank, CityState, Difficulty, GameEvent, GameScore, PolicyId, VoteCount } from '@viralnet/engine';
import type { Socket } from 'socket.io-client';
import { API_URL } from '../../core/api/api-url';
import { ask, openGameSocket } from '../../core/api/game-socket';
import { Auth } from '../../core/auth/auth';

export interface AudienceSetup {
  pathogenId: string;
  originCityId: string;
  difficulty: Difficulty;
}

/** What the server sends after every day (apps/server/src/multiplayer/audience.ts). */
export interface AudienceState {
  code: string;
  status: 'lobby' | 'running' | 'finished';
  setup: AudienceSetup;
  mayors: number;
  cityMayors: Record<string, number>;
  votes: VoteCount;
  nextCount: number | null;
  game: null | {
    day: number;
    maxDays: number;
    budget: number;
    startBudget: number;
    trust: number;
    dailyCost: number;
    active: Record<PolicyId, boolean>;
    totals: { I: number; D: number; V: number; cumulativeInfected: number };
    cities: Omit<CityState, 'history'>[];
  };
  news: GameEvent[];
  result: { score: GameScore; cities: CityRank[] } | null;
}

export type Failure = { ok: false; error: string };
export type LookAnswer = { ok: true; status: AudienceState['status']; cityMayors: Record<string, number> } | Failure;
type Seat = { ok: true; code: string; mayorId: string; cityId: string; ballot: PolicyId[] | null };
export type JoinAnswer = Seat | Failure;

const HOST_KEY = 'viralnet.audience.host';
const MAYOR_KEY = 'viralnet.audience.mayor';

/**
 * One audience mode connection, used by the big screen and by the phones. Phones lock their screen
 * and lose the connection all the time, so after every reconnect the service takes its place in the
 * room again by itself. The host's room and the mayor's id are kept in localStorage for a reload.
 */
@Injectable()
export class AudienceService {
  private readonly apiUrl = inject(API_URL);
  private readonly auth = inject(Auth);
  private socket: Socket | null = null;
  private newsId = 0;
  /** How to get back into the room after a lost connection; null when we are not in one. */
  private comeBack: (() => Promise<{ ok: true } | Failure>) | null = null;

  /** False when the site has no API (audience mode needs the server). */
  readonly enabled = this.apiUrl !== '';
  readonly connected = signal(false);
  readonly state = signal<AudienceState | null>(null);
  /** True when the host closed the room, or it is gone. */
  readonly closed = signal(false);
  /** News so far, newest first (the server sends only the new ones each time). */
  readonly news = signal<(GameEvent & { id: number })[]>([]);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.comeBack = null;
      this.socket?.disconnect();
    });
  }

  // ----- Big screen -----

  async create(setup: AudienceSetup): Promise<{ ok: true; code: string } | Failure> {
    const answer = await this.send<{ ok: true; code: string }>('create', { setup });
    if (answer.ok) this.enterAsHost(answer.code);
    return answer;
  }

  /** After a reload: opens the room this browser was hosting, if it is still there. */
  async resumeHost(): Promise<void> {
    const code = localStorage.getItem(HOST_KEY);
    if (!this.enabled || !code || !this.auth.token()) return;
    const answer = await this.send('host', { code });
    if (answer.ok) this.enterAsHost(code);
    else if (answer.error !== 'server') localStorage.removeItem(HOST_KEY);
  }

  start(): Promise<{ ok: true } | Failure> {
    return this.send('start');
  }

  /** Ends the room for everyone and goes back to the form. */
  async close(): Promise<void> {
    this.comeBack = null;
    if (!this.closed()) await this.send('close');
    localStorage.removeItem(HOST_KEY);
    this.closed.set(false);
    this.state.set(null);
    this.news.set([]);
  }

  private enterAsHost(code: string): void {
    localStorage.setItem(HOST_KEY, code);
    this.comeBack = () => this.send('host', { code });
  }

  // ----- Phones -----

  look(code: string): Promise<LookAnswer> {
    return this.send<Extract<LookAnswer, { ok: true }>>('look', { code });
  }

  /** The id from an earlier visit to this room, if this phone was already a mayor in it. */
  storedMayor(code: string): string | null {
    try {
      const saved = JSON.parse(localStorage.getItem(MAYOR_KEY) ?? 'null') as { code?: string; mayorId?: string } | null;
      return saved?.code === code ? (saved.mayorId ?? null) : null;
    } catch {
      return null;
    }
  }

  async join(code: string, cityId: string | null, mayorId: string | null): Promise<JoinAnswer> {
    const answer = await this.send<Seat>('join', { code, cityId, mayorId });
    if (answer.ok) {
      const { mayorId: id, cityId: city } = answer;
      localStorage.setItem(MAYOR_KEY, JSON.stringify({ code, mayorId: id }));
      this.comeBack = () => this.send('join', { code, cityId: city, mayorId: id });
    }
    return answer;
  }

  /** Sends the whole ballot, so a lost message can't leave half of it behind. */
  vote(policies: readonly PolicyId[]): Promise<{ ok: true } | Failure> {
    return this.send('vote', { policies });
  }

  // ----- Connection -----

  private send<T extends { ok: true } = { ok: true }>(event: string, body?: unknown): Promise<T | Failure> {
    return ask<T>(this.connect(), event, body);
  }

  private connect(): Socket {
    if (this.socket) return this.socket;
    const socket = openGameSocket(this.apiUrl, 'audience', this.auth.token());
    socket.on('connect', () => {
      this.connected.set(true);
      void this.comeBack?.().then((answer) => {
        if (!answer.ok && answer.error === 'not_found') this.closed.set(true);
      });
    });
    socket.on('disconnect', () => this.connected.set(false));
    socket.on('closed', () => {
      this.comeBack = null;
      this.closed.set(true);
    });
    socket.on('state', (state: AudienceState) => {
      if (state.news.length) {
        const items = state.news.map((e) => ({ ...e, id: this.newsId++ })).reverse();
        this.news.update((list) => [...items, ...list].slice(0, 20));
      }
      this.state.set(state);
    });
    this.socket = socket;
    return socket;
  }
}

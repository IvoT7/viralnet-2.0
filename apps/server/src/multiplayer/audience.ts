import { Logger } from '@nestjs/common';
import {
  applyVotes,
  AUDIENCE_RULES,
  CITIES,
  type CityRank,
  countVotes,
  createGame,
  dailyCost,
  type GameEvent,
  type GameScore,
  type GameState,
  isVoteDay,
  nationalTotals,
  type Pathogen,
  PATHOGENS,
  POLICIES,
  type PolicyId,
  rankCities,
  scoreGame,
  stepGame,
  type VoteCount,
} from '@viralnet/engine';
import { randomInt, randomUUID } from 'node:crypto';
import type { GameRecordStore } from './game-record.store.js';
import { newCode } from './room-code.js';
import { parseSetup, RoomError, type RoomSetup, type RoomUser } from './rooms.js';

/** One phone in the room. No account and no name: nobody can put a rude word on the projector. */
interface Mayor {
  cityId: string;
  /** The socket it uses now, or null while the phone is locked or offline. */
  socketId: string | null;
  /** The measures it supports; null until the first vote. */
  ballot: PolicyId[] | null;
}

interface AudienceRoom {
  code: string;
  setup: RoomSetup;
  disease: Pathogen;
  hostId: string;
  status: 'lobby' | 'running' | 'finished';
  mayors: Map<string, Mayor>;
  game: GameState | null;
  news: GameEvent[];
  timer: ReturnType<typeof setInterval> | null;
  sessionId: string | null;
  result: { score: GameScore; cities: CityRank[] } | null;
  lastActivity: number;
}

/** What the big screen and every phone get after each day. */
export interface AudienceState {
  code: string;
  status: AudienceRoom['status'];
  setup: RoomSetup;
  /** Phones connected right now, and how many of them there are in each city. */
  mayors: number;
  cityMayors: Record<string, number>;
  /** The votes as they are now; they count on `nextCount`. */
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
    totals: ReturnType<typeof nationalTotals>;
    cities: Omit<GameState['world']['cities'][number], 'history'>[];
  };
  news: GameEvent[];
  result: AudienceRoom['result'];
}

/** What a phone gets back when it joins; it keeps the id to come back as the same mayor. */
export interface MayorSeat {
  mayorId: string;
  cityId: string;
  ballot: PolicyId[] | null;
}

export const MAX_AUDIENCE_ROOMS = 20;
export const MAX_MAYORS = 200;
/** Lobbies and finished games are removed after this much quiet time. */
const IDLE_MS = 30 * 60 * 1000;

/**
 * Audience mode rooms, in the server's memory like the Virus vs Ministry rooms. The host opens a
 * room on the projector, phones join as mayors with the code, and the server runs the game and
 * counts the votes (engine `audience.ts`). The game is saved as `game_sessions.mode = "audience"`,
 * with one event per count.
 */
export class AudienceManager {
  private readonly rooms = new Map<string, AudienceRoom>();
  private readonly logger = new Logger('Audience');
  private onState: (code: string, state: AudienceState) => void = () => undefined;
  private onClosed: (code: string) => void = () => undefined;

  constructor(
    private readonly store: GameRecordStore,
    /** Milliseconds per game day (AUDIENCE_DAY_MS); a game is 180 days. */
    readonly dayMs = 1000,
  ) {}

  /** The gateway sends updates, and the news that a room is gone, through these. */
  listen(onState: (code: string, state: AudienceState) => void, onClosed: (code: string) => void): void {
    this.onState = onState;
    this.onClosed = onClosed;
  }

  /** Opens a room. A host has one room at a time: a new one closes the old one. */
  create(host: RoomUser, setup: unknown, pathogens: readonly Pathogen[] = PATHOGENS): string {
    const parsed = parseSetup(setup, pathogens);
    for (const room of this.rooms.values()) if (room.hostId === host.id) this.remove(room);
    if (this.rooms.size >= MAX_AUDIENCE_ROOMS) throw new RoomError('too_many_rooms');
    const code = newCode((c) => this.rooms.has(c));
    this.rooms.set(code, {
      code,
      ...parsed,
      hostId: host.id,
      status: 'lobby',
      mayors: new Map(),
      game: null,
      news: [],
      timer: null,
      sessionId: null,
      result: null,
      lastActivity: Date.now(),
    });
    return code;
  }

  /** Only the host may do this: also used when the big screen is reloaded. */
  checkHost(code: string, userId: string): void {
    if (this.get(code).hostId !== userId) throw new RoomError('not_host');
  }

  /** What a phone shows before it joins: does the room exist, and which cities still need a mayor. */
  look(code: string): Pick<AudienceState, 'status' | 'cityMayors'> {
    const room = this.get(code);
    return { status: room.status, cityMayors: cityMayors(room) };
  }

  /**
   * Makes the phone a mayor. People can join late, while the game is running. With the id from an
   * earlier join it is the same mayor again, with the same city and votes.
   */
  join(code: string, socketId: string, cityId: unknown, mayorId?: unknown): MayorSeat {
    const room = this.get(code);
    const known = typeof mayorId === 'string' ? room.mayors.get(mayorId) : undefined;
    if (known) {
      known.socketId = socketId;
      this.touch(room);
      return { mayorId: mayorId as string, cityId: known.cityId, ballot: known.ballot };
    }
    const city = CITIES.find((c) => c.id === cityId);
    if (!city) throw new RoomError('bad_request');
    if (room.status === 'finished') throw new RoomError('refused_over');
    if (room.mayors.size >= MAX_MAYORS) throw new RoomError('full');
    const id = randomUUID();
    room.mayors.set(id, { cityId: city.id, socketId, ballot: null });
    this.touch(room);
    return { mayorId: id, cityId: city.id, ballot: null };
  }

  /** A phone went away. Its last vote stays for when it comes back, but doesn't count until then. */
  disconnect(code: string, socketId: string): void {
    const room = this.rooms.get(code);
    const mayor = room && mayorOf(room, socketId);
    if (!room || !mayor) return;
    mayor.socketId = null;
    if (room.status === 'lobby') this.touch(room);
  }

  /** Replaces the phone's whole ballot. Everyone sees the new totals with the next day. */
  vote(code: string, socketId: string, input: unknown): PolicyId[] {
    const room = this.get(code);
    const mayor = mayorOf(room, socketId);
    if (!mayor) throw new RoomError('not_player');
    if (room.status === 'finished') throw new RoomError('refused_over');
    const list = (input as { policies?: unknown } | null | undefined)?.policies;
    if (!Array.isArray(list)) throw new RoomError('bad_request');
    mayor.ballot = POLICIES.filter((p) => list.includes(p.id)).map((p) => p.id);
    room.lastActivity = Date.now();
    return mayor.ballot;
  }

  start(code: string): void {
    const room = this.get(code);
    if (room.status !== 'lobby') throw new RoomError('running');
    if (connected(room).length === 0) throw new RoomError('not_ready');
    room.game = createGame({
      disease: room.disease,
      originCityId: room.setup.originCityId,
      difficulty: room.setup.difficulty,
      seed: randomInt(1_000_000),
    });
    room.status = 'running';
    room.news = [...room.game.log];
    void this.store
      .start(room.setup.pathogenId, [{ userId: room.hostId, side: 'ministry' }], 'audience')
      .then((id) => (room.sessionId = id))
      .catch((error) => this.logger.error(`Could not save the game: ${String(error)}`));
    this.count(room);
    room.timer = setInterval(() => this.tick(room), this.dayMs);
    this.touch(room);
  }

  close(code: string): void {
    this.remove(this.get(code));
  }

  state(code: string): AudienceState {
    return this.snapshot(this.get(code));
  }

  /** Removes rooms that have been quiet for a long time. Called every few minutes. */
  sweep(now = Date.now()): void {
    for (const room of this.rooms.values()) {
      if (room.status !== 'running' && now - room.lastActivity > IDLE_MS) this.remove(room);
    }
  }

  get size(): number {
    return this.rooms.size;
  }

  stopAll(): void {
    for (const room of this.rooms.values()) if (room.timer) clearInterval(room.timer);
  }

  private tick(room: AudienceRoom): void {
    const game = room.game;
    if (!game || room.status !== 'running') return;
    room.news.push(...stepGame(game));
    if (game.status === 'over') {
      if (room.timer) clearInterval(room.timer);
      room.timer = null;
      room.status = 'finished';
      room.result = { score: scoreGame(game), cities: rankCities(game.world) };
      if (room.sessionId) {
        void this.store.finish(room.sessionId, [{ userId: room.hostId, score: room.result.score.score }]).catch(() => undefined);
      }
    } else if (isVoteDay(game.world.day)) {
      this.count(room);
    }
    this.touch(room);
  }

  private count(room: AudienceRoom): void {
    const game = room.game!;
    const votes = countVotes(ballots(room));
    room.news.push(...applyVotes(game, votes));
    if (!room.sessionId || votes.voters === 0) return;
    const on = POLICIES.filter((p) => game.active[p.id]).map((p) => p.id);
    void this.store.addEvent(room.sessionId, game.world.day, { type: 'count', voters: votes.voters, on }).catch(() => undefined);
  }

  private remove(room: AudienceRoom): void {
    if (room.timer) clearInterval(room.timer);
    // A game that was stopped in the middle has no result worth keeping.
    if (room.status === 'running' && room.sessionId) void this.store.delete(room.sessionId).catch(() => undefined);
    this.rooms.delete(room.code);
    this.onClosed(room.code);
  }

  private touch(room: AudienceRoom): void {
    room.lastActivity = Date.now();
    this.onState(room.code, this.snapshot(room));
    room.news = [];
  }

  private get(code: string): AudienceRoom {
    const room = this.rooms.get(code);
    if (!room) throw new RoomError('not_found');
    return room;
  }

  private snapshot(room: AudienceRoom): AudienceState {
    const g = room.game;
    const step = AUDIENCE_RULES.voteEveryDays;
    return {
      code: room.code,
      status: room.status,
      setup: room.setup,
      mayors: connected(room).length,
      cityMayors: cityMayors(room),
      votes: countVotes(ballots(room)),
      nextCount: g && room.status === 'running' ? (Math.floor(g.world.day / step) + 1) * step : null,
      game: g && {
        day: g.world.day,
        maxDays: g.config.maxDays,
        budget: g.budget,
        startBudget: g.startBudget,
        trust: g.trust,
        dailyCost: dailyCost(g.active),
        active: { ...g.active },
        totals: nationalTotals(g.world),
        cities: g.world.cities.map(({ history: _history, ...c }) => ({ ...c })),
      },
      news: [...room.news],
      result: room.result,
    };
  }
}

function connected(room: AudienceRoom): Mayor[] {
  return [...room.mayors.values()].filter((m) => m.socketId !== null);
}

function ballots(room: AudienceRoom): PolicyId[][] {
  return connected(room).flatMap((m) => (m.ballot ? [m.ballot] : []));
}

function cityMayors(room: AudienceRoom): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const m of connected(room)) counts[m.cityId] = (counts[m.cityId] ?? 0) + 1;
  return counts;
}

function mayorOf(room: AudienceRoom, socketId: string): Mayor | undefined {
  return [...room.mayors.values()].find((m) => m.socketId === socketId);
}

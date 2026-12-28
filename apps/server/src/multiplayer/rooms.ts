import { Logger } from '@nestjs/common';
import {
  applyVersusAction,
  CITIES,
  compliance,
  createRng,
  createVersus,
  dailyCost,
  DIFFICULTIES,
  type Difficulty,
  type GameEvent,
  MUTATIONS,
  type MutationKind,
  nationalTotals,
  type Pathogen,
  PATHOGENS,
  POLICIES,
  type PolicyId,
  type Rng,
  scoreVersus,
  type Side,
  stepVersus,
  type VersusAction,
  type VersusScore,
  type VersusState,
} from '@viralnet/engine';
import { randomInt } from 'node:crypto';
import { computerMove } from './computer.js';
import type { GameRecordStore } from './game-record.store.js';
import { newCode } from './room-code.js';

/** Who is playing: from the JWT, with the name from the users table. */
export interface RoomUser {
  id: string;
  displayName: string;
  /** Somebody without an account. They can only play against the computer, and the game is not saved. */
  guest?: boolean;
}

export interface RoomSetup {
  pathogenId: string;
  originCityId: string;
  difficulty: Difficulty;
}

/** A move as the browser sends it; the server adds the side from the player's seat. */
export type ClientAction =
  | { type: 'policy'; policyId: PolicyId }
  | { type: 'outbreak'; cityId: string }
  | { type: 'mutate'; kind: MutationKind };

/** One line of the move history (FR-13). */
export interface HistoryEntry {
  day: number;
  side: Side;
  /** Empty for the computer and for a guest: the website has those words in both languages. */
  name: string;
  action: ClientAction;
  /** For a measure: true when it was switched on, false when off. */
  on?: boolean;
}

export type RoomErrorCode =
  | 'login'
  | 'not_found'
  | 'full'
  | 'side_taken'
  | 'not_host'
  | 'not_ready'
  | 'not_player'
  | 'running'
  | 'too_many_rooms'
  | 'bad_request'
  | `refused_${string}`;

export class RoomError extends Error {
  constructor(readonly code: RoomErrorCode) {
    super(code);
  }
}

interface Seat {
  userId: string;
  displayName: string;
  connected: boolean;
}

interface Room {
  code: string;
  setup: RoomSetup;
  /** Copied when the room opens, so a change on the admin page can't touch a game in progress. */
  disease: Pathogen;
  seed: number;
  hostId: string;
  seats: Record<Side, Seat | null>;
  /** The side the computer plays, or null when both players are people. */
  computer: Side | null;
  /** The computer's own random numbers, so its choices don't change the epidemic. */
  computerRng: Rng;
  /** The host has no account. */
  guest: boolean;
  status: 'lobby' | 'running' | 'finished';
  versus: VersusState | null;
  history: HistoryEntry[];
  /** Events since the last update, for the news ticker. */
  news: GameEvent[];
  spectators: Set<string>;
  timer: ReturnType<typeof setInterval> | null;
  sessionId: string | null;
  result: VersusScore | null;
  lastActivity: number;
}

/** What everyone in a room (players and spectators) gets after every day and every move. */
export interface RoomState {
  code: string;
  status: Room['status'];
  setup: RoomSetup;
  /** For the waiting room: what the two are about to play with. */
  disease: Pathogen['name'];
  hostSide: Side | null;
  seats: Record<Side, { name: string; connected: boolean } | null>;
  computer: Side | null;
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
    totals: ReturnType<typeof nationalTotals>;
    cities: {
      id: string;
      population: number;
      S: number;
      E: number;
      I: number;
      R: number;
      D: number;
      V: number;
      cumulativeInfected: number;
      firstCaseDay: number | null;
      hospitalized: number;
      capacity: number;
      overloaded: boolean;
    }[];
  };
  news: GameEvent[];
  /** Newest first, at most HISTORY_SHOWN. */
  history: HistoryEntry[];
  result: VersusScore | null;
}

export const MAX_ROOMS = 100;
/** Guests can't fill all the rooms, so there is always place for people with an account. */
export const MAX_GUEST_ROOMS = 40;
/** No account can have this id: real ones are UUIDs. */
const COMPUTER_ID = 'computer';
const HISTORY_SHOWN = 50;
/** Lobbies and finished games are removed after this much quiet time. */
const IDLE_MS = 30 * 60 * 1000;

/**
 * The Virus vs Ministry rooms (FR-11–13), kept in the server's memory: a game lasts about two
 * minutes and the API runs as one instance. The server runs the epidemic with the shared engine
 * and is the only one who changes it; players only send moves. Every game is also written to the
 * database (game_sessions, game_players, game_events).
 */
export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  private readonly logger = new Logger('Versus');
  private listener: (code: string, state: RoomState) => void = () => undefined;

  constructor(
    private readonly store: GameRecordStore,
    /** Milliseconds per game day (VERSUS_DAY_MS); a game is 180 days. */
    readonly dayMs = 700,
  ) {}

  /** The gateway sends every update to the room's sockets through this. */
  onUpdate(listener: (code: string, state: RoomState) => void): void {
    this.listener = listener;
  }

  /**
   * `pathogens`: what the host may choose from (the gateway adds the diseases from the admin page).
   * With `computer`, the computer takes the other side and the host can start at once.
   */
  create(user: RoomUser, setup: unknown, side: unknown, pathogens: readonly Pathogen[] = PATHOGENS, computer = false): string {
    if (user.guest && !computer) throw new RoomError('login');
    const parsed = parseSetup(setup, pathogens);
    const seat = parseSide(side);
    const guests = [...this.rooms.values()].filter((r) => r.guest).length;
    if (this.rooms.size >= MAX_ROOMS || (user.guest && guests >= MAX_GUEST_ROOMS)) throw new RoomError('too_many_rooms');
    const other: Side = seat === 'ministry' ? 'virus' : 'ministry';
    const seed = randomInt(1_000_000);
    const code = newCode((c) => this.rooms.has(c));
    const room: Room = {
      code,
      ...parsed,
      seed,
      hostId: user.id,
      seats: { ministry: null, virus: null },
      computer: computer ? other : null,
      computerRng: createRng(seed + 1),
      guest: user.guest ?? false,
      status: 'lobby',
      versus: null,
      history: [],
      news: [],
      spectators: new Set(),
      timer: null,
      sessionId: null,
      result: null,
      lastActivity: Date.now(),
    };
    room.seats[seat] = { userId: user.id, displayName: user.displayName, connected: true };
    if (computer) room.seats[other] = { userId: COMPUTER_ID, displayName: '', connected: true };
    this.rooms.set(code, room);
    return code;
  }

  /** Takes the free seat (or the one asked for). Joining a room you already sit in reconnects you. */
  join(code: string, user: RoomUser, side?: unknown): Side {
    const room = this.get(code);
    const mine = this.seatOf(room, user.id);
    if (mine) {
      room.seats[mine]!.connected = true;
      this.touch(room);
      return mine;
    }
    if (room.status !== 'lobby') throw new RoomError('running');
    const free = (['ministry', 'virus'] as const).filter((s) => room.seats[s] === null);
    if (free.length === 0) throw new RoomError('full');
    const wanted = side === undefined ? free[0] : parseSide(side);
    if (room.seats[wanted] !== null) throw new RoomError('side_taken');
    room.seats[wanted] = { userId: user.id, displayName: user.displayName, connected: true };
    this.touch(room);
    return wanted;
  }

  /** Spectators (FR-13) only watch; guests can too. */
  watch(code: string, socketId: string): void {
    const room = this.get(code);
    room.spectators.add(socketId);
    this.touch(room);
  }

  /** A socket went away: a player's seat stays theirs (they can come back), a spectator is gone. */
  disconnect(code: string, socketId: string, userId?: string): void {
    const room = this.rooms.get(code);
    if (!room) return;
    room.spectators.delete(socketId);
    const side = userId ? this.seatOf(room, userId) : null;
    if (side && room.guest) {
      // A guest can't come back without an account, so nobody is playing any more.
      if (room.timer) clearInterval(room.timer);
      this.rooms.delete(code);
      return;
    }
    if (side) {
      if (room.status === 'lobby') room.seats[side] = null;
      else room.seats[side]!.connected = false;
    }
    const people = (['ministry', 'virus'] as const).filter((s) => room.seats[s] && s !== room.computer);
    if (room.status === 'lobby' && people.length === 0) {
      this.rooms.delete(code);
      return;
    }
    this.touch(room);
  }

  start(code: string, userId: string): void {
    const room = this.get(code);
    if (room.hostId !== userId) throw new RoomError('not_host');
    if (room.status !== 'lobby') throw new RoomError('running');
    const ministry = room.seats.ministry;
    const virus = room.seats.virus;
    if (!ministry || !virus) throw new RoomError('not_ready');
    room.versus = createVersus({
      disease: room.disease,
      originCityId: room.setup.originCityId,
      difficulty: ministryDifficulty(room),
      seed: room.seed,
    });
    room.status = 'running';
    room.news = [...room.versus.game.log];
    // Only accounts can be saved: a game against the computer has one player, a guest's game has none.
    if (!room.guest) {
      void this.store
        .start(room.setup.pathogenId, accounts(room), room.computer ? 'computer' : 'versus')
        .then((id) => (room.sessionId = id))
        .catch((error) => this.logger.error(`Could not save the game: ${String(error)}`));
    }
    room.timer = setInterval(() => this.tick(room), this.dayMs);
    this.touch(room);
  }

  act(code: string, userId: string, input: unknown): void {
    const room = this.get(code);
    const side = this.seatOf(room, userId);
    if (!side) throw new RoomError('not_player');
    if (room.status !== 'running' || !room.versus) throw new RoomError('refused_over');
    const action = parseAction(input);
    if ((side === 'ministry') !== (action.type === 'policy')) throw new RoomError('bad_request');
    this.apply(room, room.versus, side, action);
    this.touch(room);
  }

  /** One move, by a person or by the computer. The engine checks both the same way. */
  private apply(room: Room, versus: VersusState, side: Side, action: ClientAction): void {
    const result = applyVersusAction(versus, { side, ...action } as VersusAction);
    if (!result.ok) throw new RoomError(`refused_${result.reason}`);
    const { userId, displayName } = room.seats[side]!;
    const day = versus.game.world.day;
    const entry: HistoryEntry = { day, side, name: displayName, action };
    if (action.type === 'policy') entry.on = versus.game.active[action.policyId];
    room.history.push(entry);
    room.news.push(...result.events);
    if (room.sessionId) {
      void this.store.addEvent(room.sessionId, day, { side, userId, ...action }).catch(() => undefined);
    }
  }

  private computerTurn(room: Room, versus: VersusState): void {
    if (!room.computer) return;
    const move = computerMove(versus, room.computer, room.setup.difficulty, room.computerRng);
    if (!move) return;
    try {
      const { side, ...action } = move;
      this.apply(room, versus, side, action);
    } catch (error) {
      // It should only choose moves that are possible. If not, it misses a turn and the game goes on.
      this.logger.warn(`The computer tried a move that is not possible: ${String(error)}`);
    }
  }

  state(code: string): RoomState {
    return this.snapshot(this.get(code));
  }

  /** Which seat a user has in a room, or null. */
  sideOf(code: string, userId: string): Side | null {
    const room = this.rooms.get(code);
    return room ? this.seatOf(room, userId) : null;
  }

  /** Removes rooms that have been quiet for a long time. Called every few minutes. */
  sweep(now = Date.now()): void {
    for (const [code, room] of this.rooms) {
      if (room.status !== 'running' && now - room.lastActivity > IDLE_MS) this.rooms.delete(code);
    }
  }

  get size(): number {
    return this.rooms.size;
  }

  stopAll(): void {
    for (const room of this.rooms.values()) if (room.timer) clearInterval(room.timer);
  }

  private tick(room: Room): void {
    const v = room.versus;
    if (!v || room.status !== 'running') return;
    this.computerTurn(room, v);
    room.news.push(...stepVersus(v));
    if (v.game.status === 'over') {
      if (room.timer) clearInterval(room.timer);
      room.timer = null;
      room.status = 'finished';
      room.result = scoreVersus(v);
      const scores = accounts(room).map((p) => ({ userId: p.userId, score: room.result![p.side] }));
      if (room.sessionId) void this.store.finish(room.sessionId, scores).catch(() => undefined);
    }
    this.touch(room);
  }

  /** Sends the new state to everyone in the room. */
  private touch(room: Room): void {
    room.lastActivity = Date.now();
    this.listener(room.code, this.snapshot(room));
    room.news = [];
  }

  private get(code: unknown): Room {
    const room = typeof code === 'string' ? this.rooms.get(code.toUpperCase()) : undefined;
    if (!room) throw new RoomError('not_found');
    return room;
  }

  private seatOf(room: Room, userId: string): Side | null {
    if (room.seats.ministry?.userId === userId) return 'ministry';
    if (room.seats.virus?.userId === userId) return 'virus';
    return null;
  }

  private snapshot(room: Room): RoomState {
    const v = room.versus;
    const seat = (s: Seat | null) => (s ? { name: s.displayName, connected: s.connected } : null);
    return {
      code: room.code,
      status: room.status,
      setup: room.setup,
      disease: room.disease.name,
      hostSide: this.seatOf(room, room.hostId),
      seats: { ministry: seat(room.seats.ministry), virus: seat(room.seats.virus) },
      computer: room.computer,
      spectators: room.spectators.size,
      game: v && {
        day: v.game.world.day,
        maxDays: v.game.config.maxDays,
        budget: v.game.budget,
        startBudget: v.game.startBudget,
        trust: v.game.trust,
        compliance: compliance(v.game),
        dailyCost: dailyCost(v.game.active),
        active: { ...v.game.active },
        virusPoints: v.virusPoints,
        variants: v.game.variants.map((x) => ({ ...x })),
        r0: v.game.world.disease.r0,
        ifr: v.game.world.disease.ifr,
        endReason: v.game.endReason,
        totals: nationalTotals(v.game.world),
        cities: v.game.world.cities.map(({ history: _history, ...c }) => ({ ...c })),
      },
      news: [...room.news],
      history: room.history.slice(-HISTORY_SHOWN).reverse(),
      result: room.result,
    };
  }
}

/** The players with an account, for the database. */
function accounts(room: Room): { userId: string; side: Side }[] {
  return (['ministry', 'virus'] as const).filter((s) => s !== room.computer).map((s) => ({ userId: room.seats[s]!.userId, side: s }));
}

/**
 * The difficulty says how much money and trust the Ministry starts with. Against the computer it means
 * how hard the game is for you, so when you are the Virus, "hard" gives the Ministry the easy start.
 */
function ministryDifficulty(room: Room): Difficulty {
  if (room.computer !== 'ministry') return room.setup.difficulty;
  return ({ easy: 'hard', normal: 'normal', hard: 'easy' } as const)[room.setup.difficulty];
}

function parseSide(value: unknown): Side {
  if (value === 'ministry' || value === 'virus') return value;
  throw new RoomError('bad_request');
}

export function parseSetup(value: unknown, pathogens: readonly Pathogen[] = PATHOGENS): { setup: RoomSetup; disease: Pathogen } {
  const s = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const pathogenId = s['pathogenId'];
  const originCityId = s['originCityId'];
  const difficulty = s['difficulty'];
  const disease = pathogens.find((p) => p.id === pathogenId);
  if (!disease) throw new RoomError('bad_request');
  if (!CITIES.some((c) => c.id === originCityId)) throw new RoomError('bad_request');
  if (typeof difficulty !== 'string' || !Object.hasOwn(DIFFICULTIES, difficulty)) throw new RoomError('bad_request');
  return { setup: { pathogenId: disease.id, originCityId: originCityId as string, difficulty: difficulty as Difficulty }, disease };
}

export function parseAction(value: unknown): ClientAction {
  const a = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  if (a['type'] === 'policy' && POLICIES.some((p) => p.id === a['policyId'])) {
    return { type: 'policy', policyId: a['policyId'] as PolicyId };
  }
  if (a['type'] === 'outbreak' && CITIES.some((c) => c.id === a['cityId'])) {
    return { type: 'outbreak', cityId: a['cityId'] as string };
  }
  if (a['type'] === 'mutate' && typeof a['kind'] === 'string' && Object.hasOwn(MUTATIONS, a['kind'])) {
    return { type: 'mutate', kind: a['kind'] as MutationKind };
  }
  throw new RoomError('bad_request');
}

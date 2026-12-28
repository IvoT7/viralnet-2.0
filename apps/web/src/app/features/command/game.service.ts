import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import {
  compliance,
  createGame,
  dailyCost,
  type Difficulty,
  type GameEvent,
  type GameMove,
  type GameScore,
  type GameState,
  getPathogen,
  isUnlocked,
  nationalTotals,
  type Pathogen,
  POLICIES,
  type PolicyId,
  scoreGame,
  stepGame,
  togglePolicy,
  type ToggleResult,
} from '@viralnet/engine';
import { isBuiltIn } from '../../core/api/diseases';
import type { GameReplay, GameSubmission } from './leaderboard-api';
import { readSavedGame, type SavedGame, writeSavedGame } from './saved-game';

export type Speed = 0 | 1 | 2 | 4;

export interface GameSetup {
  pathogenId: string;
  originCityId: string;
  difficulty: Difficulty;
}

export interface NewsItem extends GameEvent {
  id: number;
}

const MS_PER_DAY: Record<Exclude<Speed, 0>, number> = { 1: 700, 2: 340, 4: 140 };

/**
 * Holds one Command Center game. The engine object is mutable for speed;
 * `tick` is bumped after every change so signals and templates update.
 */
@Injectable()
export class GameService {
  private game: GameState | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private disease: Pathogen | null = null;
  private newsId = 0;
  /** Every accepted toggle, in order: with the setup and seed, enough to replay the game. */
  private moves: GameMove[] = [];
  /** Moves that still have to be made by themselves: a game being watched, or continued after a refresh. */
  private planned: readonly GameMove[] = [];

  readonly phase = signal<'setup' | 'playing' | 'over'>('setup');
  readonly speed = signal<Speed>(1);
  readonly tick = signal(0);
  readonly selectedCityId = signal<string | null>(null);
  readonly news = signal<NewsItem[]>([]);
  readonly score = signal<GameScore | null>(null);
  readonly setup = signal<GameSetup | null>(null);
  /** The leaderboard game being watched; null when you play yourself. */
  readonly watching = signal<GameReplay | null>(null);
  /** Your last game from this browser, which can be continued. */
  readonly saved = signal<SavedGame | null>(readSavedGame());
  /** Only the built-in diseases count for the leaderboard: they are the same for everybody and never change. */
  readonly ranked = computed(() => isBuiltIn(this.setup()?.pathogenId ?? ''));

  readonly snapshot = computed(() => {
    this.tick();
    const g = this.game;
    if (!g) return null;
    return {
      day: g.world.day,
      maxDays: g.config.maxDays,
      totals: nationalTotals(g.world),
      history: g.world.history,
      cities: [...g.world.cities],
      budget: g.budget,
      startBudget: g.startBudget,
      trust: g.trust,
      active: { ...g.active },
      compliance: compliance(g),
      dailyCost: dailyCost(g.active),
      unlocked: Object.fromEntries(POLICIES.map((p) => [p.id, isUnlocked(g, p.id)])) as Record<PolicyId, boolean>,
      endReason: g.endReason,
      baseline: g.baseline,
      variants: [...g.variants],
      r0: g.world.disease.r0,
      ifr: g.world.disease.ifr,
      vaccineEfficacy: g.vaccineEfficacy,
    };
  });

  readonly selectedCity = computed(() => {
    const id = this.selectedCityId();
    const snap = this.snapshot();
    return id && snap ? (snap.cities.find((c) => c.id === id) ?? null) : null;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopClock());
  }

  /**
   * The daily challenge gives a seed, so everybody gets the same outbreak; other games get a random one.
   * A disease an admin added is not in the engine, so the caller passes it.
   */
  start(setup: GameSetup, seed = Math.floor(Math.random() * 1_000_000), disease: Pathogen = getPathogen(setup.pathogenId)): void {
    this.watching.set(null);
    this.build(setup, seed, disease, []);
    this.selectedCityId.set(null);
    this.speed.set(1);
    this.save();
    this.schedule();
  }

  /** Plays the saved game again up to the day it stopped and goes on from there. False when that is not possible. */
  continueSaved(): boolean {
    const saved = this.saved();
    if (!saved) return false;
    this.watching.set(null);
    try {
      this.build(saved.setup, saved.seed, saved.disease, saved.moves);
    } catch {
      return this.dropSaved();
    }
    this.advanceTo(saved.day);
    // The rules changed since then, so this would be a different game.
    if (this.planned.length > 0 || this.game?.world.day !== saved.day) return this.dropSaved();
    this.selectedCityId.set(null);
    this.speed.set(1);
    this.schedule();
    return true;
  }

  /** Shows a leaderboard game from its first day. Your own saved game stays as it is. */
  watch(replay: GameReplay): void {
    this.watching.set(replay);
    this.selectedCityId.set(null);
    this.speed.set(1);
    this.seek(0);
  }

  /** Jumps to a day of the game being watched. Going back means playing it again from the start. */
  seek(day: number): void {
    const replay = this.watching();
    if (!replay) return;
    if (!this.game || day <= this.game.world.day) {
      const { pathogen: pathogenId, originCityId, difficulty, seed, moves } = replay;
      this.build({ pathogenId, originCityId, difficulty }, seed, getPathogen(pathogenId), moves);
    }
    this.advanceTo(day);
    this.schedule();
  }

  /** A new game on its first day, with moves that will be made on their own days. */
  private build(setup: GameSetup, seed: number, disease: Pathogen, planned: readonly GameMove[]): void {
    this.stopClock();
    this.setup.set(setup);
    this.disease = disease;
    this.game = createGame({
      disease,
      originCityId: setup.originCityId,
      difficulty: setup.difficulty,
      seed,
    });
    this.newsId = 0;
    this.moves = [];
    this.planned = planned;
    this.news.set(this.game.log.map((e) => ({ ...e, id: this.newsId++ })));
    this.score.set(null);
    this.phase.set('playing');
    this.makePlanned();
    this.bump();
  }

  /** Leaves the end report or the game being watched. A finished game of your own is not kept any longer. */
  backToSetup(): void {
    this.stopClock();
    if (!this.watching() && this.phase() === 'over') this.dropSaved();
    this.watching.set(null);
    this.game = null;
    this.bump();
    this.phase.set('setup');
  }

  setSpeed(speed: Speed): void {
    this.speed.set(speed);
    this.schedule();
  }

  togglePause(): void {
    this.setSpeed(this.speed() === 0 ? 1 : 0);
  }

  toggle(id: PolicyId): ToggleResult | null {
    if (!this.game || this.watching()) return null;
    const result = togglePolicy(this.game, id);
    if (result.ok) {
      this.moves.push({ day: this.game.world.day, policyId: id });
      this.pushNews([result.event]);
      this.save();
    }
    this.bump();
    return result;
  }

  /** What the leaderboard needs from a finished game; null while it is still running or when it doesn't count. */
  submission(): GameSubmission | null {
    const g = this.game;
    const setup = this.setup();
    if (!g || !setup || g.status !== 'over' || this.watching() || !this.ranked()) return null;
    return { ...setup, seed: g.config.seed, moves: [...this.moves] };
  }

  select(id: string | null): void {
    this.selectedCityId.set(id);
  }

  private schedule(): void {
    this.stopClock();
    const speed = this.speed();
    if (speed === 0 || this.phase() !== 'playing') return;
    this.timer = setTimeout(() => {
      this.step();
      this.schedule();
    }, MS_PER_DAY[speed]);
  }

  private step(): void {
    const g = this.game;
    if (!g || g.status !== 'running') return;
    if (typeof document !== 'undefined' && document.hidden) return;
    this.advanceTo(g.world.day + 1);
    this.save();
  }

  /** Simulates days, making the planned moves on the way, until this day or the end of the game. */
  private advanceTo(day: number): void {
    const g = this.game;
    if (!g) return;
    while (g.status === 'running' && g.world.day < day) {
      this.pushNews(stepGame(g));
      this.makePlanned();
    }
    if (g.endReason !== null) {
      this.score.set(scoreGame(g));
      this.phase.set('over');
      this.stopClock();
    }
    this.bump();
  }

  private makePlanned(): void {
    const g = this.game;
    while (g?.status === 'running' && this.planned[0]?.day === g.world.day) {
      const result = togglePolicy(g, this.planned[0].policyId);
      if (!result.ok) return;
      this.moves.push(this.planned[0]);
      this.planned = this.planned.slice(1);
      this.pushNews([result.event]);
    }
  }

  private save(): void {
    const setup = this.setup();
    if (!this.game || !setup || !this.disease || this.watching()) return;
    const saved = { setup, seed: this.game.config.seed, moves: [...this.moves], day: this.game.world.day, disease: this.disease };
    writeSavedGame(saved);
    this.saved.set(saved);
  }

  /** Removes the saved copy, for example once the score is on the leaderboard. */
  forgetSaved(): void {
    writeSavedGame(null);
    this.saved.set(null);
  }

  /** Always false, so `continueSaved` can return it. */
  private dropSaved(): false {
    this.forgetSaved();
    this.stopClock();
    this.phase.set('setup');
    this.game = null;
    this.bump();
    return false;
  }

  private pushNews(events: GameEvent[]): void {
    if (events.length === 0) return;
    const items = events.map((e) => ({ ...e, id: this.newsId++ }));
    this.news.update((list) => [...items.reverse(), ...list].slice(0, 40));
  }

  private bump(): void {
    this.tick.update((t) => t + 1);
  }

  private stopClock(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}

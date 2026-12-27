import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import {
  compliance,
  createGame,
  dailyCost,
  type Difficulty,
  type DiseaseParams,
  type GameEvent,
  type GameMove,
  type GameScore,
  type GameState,
  getPathogen,
  isUnlocked,
  nationalTotals,
  POLICIES,
  type PolicyId,
  scoreGame,
  stepGame,
  togglePolicy,
  type ToggleResult,
} from '@viralnet/engine';
import { isBuiltIn } from '../../core/api/diseases';
import type { GameSubmission } from './leaderboard-api';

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
  private newsId = 0;
  /** Every accepted toggle, in order: with the setup and seed, enough to replay the game. */
  private moves: GameMove[] = [];

  readonly phase = signal<'setup' | 'playing' | 'over'>('setup');
  readonly speed = signal<Speed>(1);
  readonly tick = signal(0);
  readonly selectedCityId = signal<string | null>(null);
  readonly news = signal<NewsItem[]>([]);
  readonly score = signal<GameScore | null>(null);
  readonly setup = signal<GameSetup | null>(null);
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
  start(setup: GameSetup, seed = Math.floor(Math.random() * 1_000_000), disease: DiseaseParams = getPathogen(setup.pathogenId)): void {
    this.stopClock();
    this.setup.set(setup);
    this.game = createGame({
      disease,
      originCityId: setup.originCityId,
      difficulty: setup.difficulty,
      seed,
    });
    this.newsId = 0;
    this.moves = [];
    this.news.set(this.game.log.map((e) => ({ ...e, id: this.newsId++ })));
    this.score.set(null);
    this.selectedCityId.set(null);
    this.phase.set('playing');
    this.speed.set(1);
    this.bump();
    this.schedule();
  }

  backToSetup(): void {
    this.stopClock();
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
    if (!this.game) return null;
    const result = togglePolicy(this.game, id);
    if (result.ok) {
      this.moves.push({ day: this.game.world.day, policyId: id });
      this.pushNews([result.event]);
    }
    this.bump();
    return result;
  }

  /** What the leaderboard needs from a finished game; null while it is still running or when it doesn't count. */
  submission(): GameSubmission | null {
    const g = this.game;
    const setup = this.setup();
    if (!g || !setup || g.status !== 'over' || !this.ranked()) return null;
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
    const events = stepGame(g);
    this.pushNews(events);
    if (g.endReason !== null) {
      this.score.set(scoreGame(g));
      this.phase.set('over');
      this.stopClock();
    }
    this.bump();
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

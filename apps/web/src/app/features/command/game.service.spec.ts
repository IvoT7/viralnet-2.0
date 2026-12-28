import { TestBed } from '@angular/core/testing';
import { getPathogen, replayGame, scoreGame } from '@viralnet/engine';
import { GameService } from './game.service';
import type { GameReplay } from './leaderboard-api';

describe('GameService', () => {
  let game: GameService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [GameService] });
    game = TestBed.inject(GameService);
    game.start({ pathogenId: 'covid19', originCityId: 'skopje', difficulty: 'normal' });
    game.setSpeed(0);
  });

  /** Plays the rest of the game at once, without the timer. */
  function finish() {
    while (game.phase() === 'playing') (game as unknown as { step(): void }).step();
  }

  it('records only the moves the game accepted, and only once the game is over', () => {
    expect(game.toggle('masks')?.ok).toBe(true);
    expect(game.toggle('vaccination')?.ok).toBe(false);
    expect(game.submission()).toBeNull();
    finish();
    expect(game.submission()?.moves).toEqual([{ day: 0, policyId: 'masks' }]);
  });

  it('plays a disease an admin added, but not for the leaderboard', () => {
    expect(game.ranked()).toBe(true);
    const disease = { ...getPathogen('covid19'), r0: 9 };
    game.start({ pathogenId: 'custom-1', originCityId: 'skopje', difficulty: 'normal' }, 7, disease);
    game.setSpeed(0);
    finish();
    expect(game.score()).not.toBeNull();
    expect(game.ranked()).toBe(false);
    expect(game.submission()).toBeNull();
  });

  it('sends what the server needs to get the same score', () => {
    game.toggle('masks');
    game.toggle('testing');
    finish();
    const sent = game.submission()!;
    const replay = replayGame(
      { disease: getPathogen(sent.pathogenId), originCityId: sent.originCityId, difficulty: sent.difficulty, seed: sent.seed },
      sent.moves,
    );
    expect(replay.ok).toBe(true);
    if (replay.ok) expect(scoreGame(replay.game)).toEqual(game.score());
  });

  it('plays the exact outbreak it is given (daily challenge)', () => {
    const play = (seed?: number) => {
      game.start({ pathogenId: 'sars', originCityId: 'ohrid', difficulty: 'normal' }, seed);
      game.setSpeed(0);
      finish();
      return { seed: game.submission()?.seed, score: game.score() };
    };
    const first = play(42);
    expect(first.seed).toBe(42);
    expect(play(42)).toEqual(first);
    expect(play().seed).not.toBe(42);
  });

  /** The page after a refresh: a new service that only knows what the browser saved. */
  function refresh() {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameService] });
    game = TestBed.inject(GameService);
  }
  const step = (days: number) => {
    for (let i = 0; i < days; i++) (game as unknown as { step(): void }).step();
  };

  it('continues the same game after a refresh, with the same result', () => {
    game.toggle('masks');
    step(30);
    game.toggle('testing');
    const before = game.snapshot();
    const seed = game.saved()!.seed;
    refresh();
    expect(game.phase()).toBe('setup');
    expect(game.continueSaved()).toBe(true);
    game.setSpeed(0);
    expect(game.snapshot()).toEqual(before);
    finish();
    const score = game.score();
    expect(game.submission()).toMatchObject({ seed, moves: [{ day: 0, policyId: 'masks' }, { day: 30, policyId: 'testing' }] });

    // The finished game waits too, so somebody who has to log in first can still submit it.
    refresh();
    expect(game.continueSaved()).toBe(true);
    expect(game.phase()).toBe('over');
    expect(game.score()).toEqual(score);
    game.backToSetup();
    expect(game.saved()).toBeNull();
  });

  it('ignores broken saved text and a game that is not possible any more', () => {
    localStorage.setItem('viralnet.game', '{"seed":');
    refresh();
    expect(game.saved()).toBeNull();
    game.start({ pathogenId: 'covid19', originCityId: 'skopje', difficulty: 'normal' });
    const saved = JSON.parse(localStorage.getItem('viralnet.game')!);
    localStorage.setItem('viralnet.game', JSON.stringify({ ...saved, day: 9, moves: [{ day: 3, policyId: 'vaccination' }] }));
    refresh();
    expect(game.continueSaved()).toBe(false);
    expect(game.phase()).toBe('setup');
    expect(localStorage.getItem('viralnet.game')).toBeNull();
  });

  it('shows a leaderboard game day by day, jumps both ways and can not change it', () => {
    game.toggle('masks');
    step(40);
    game.toggle('testing');
    finish();
    const { pathogenId, ...sent } = game.submission()!;
    const score = game.score()!;
    const mine = game.saved();
    game.watch({ ...sent, ...score, pathogen: pathogenId, id: 'g', userId: 'u', displayName: 'Ana', endReason: 'time', createdAt: '' } as GameReplay);
    game.setSpeed(0);
    expect(game.snapshot()?.active).toMatchObject({ masks: true, testing: false });
    game.seek(40);
    expect(game.snapshot()?.active.testing).toBe(true);
    // A copy, because the running game keeps adding days to the same history.
    const day40 = structuredClone(game.snapshot());
    expect(game.toggle('masks')).toBeNull();
    game.seek(100);
    game.seek(40);
    expect(game.snapshot()).toEqual(day40);
    finish();
    expect(game.score()).toEqual(score);
    expect(game.submission()).toBeNull();
    expect(game.saved()).toEqual(mine);
  });

  it('forgets the moves of the previous game', () => {
    game.toggle('masks');
    game.start({ pathogenId: 'influenza', originCityId: 'ohrid', difficulty: 'easy' });
    game.setSpeed(0);
    finish();
    expect(game.submission()?.moves).toEqual([]);
  });
});

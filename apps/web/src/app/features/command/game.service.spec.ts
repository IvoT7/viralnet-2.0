import { TestBed } from '@angular/core/testing';
import { getPathogen, replayGame, scoreGame } from '@viralnet/engine';
import { GameService } from './game.service';

describe('GameService', () => {
  let game: GameService;

  beforeEach(() => {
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

  it('forgets the moves of the previous game', () => {
    game.toggle('masks');
    game.start({ pathogenId: 'influenza', originCityId: 'ohrid', difficulty: 'easy' });
    game.setSpeed(0);
    finish();
    expect(game.submission()?.moves).toEqual([]);
  });
});

import { applyVersusAction, createRng, createVersus, type Difficulty, getPathogen, scoreVersus, type Side, stepVersus } from '@viralnet/engine';
import { computerMove } from './computer.js';

const LEVELS: Difficulty[] = ['easy', 'normal', 'hard'];

/** Plays a whole game. Fails when the computer tries a move the engine refuses. */
function play(computers: Partial<Record<Side, Difficulty>>, seed: number, pathogenId = 'covid19') {
  const v = createVersus({ disease: getPathogen(pathogenId), originCityId: 'skopje', difficulty: 'normal', seed });
  const rng = createRng(seed);
  const moves: string[] = [];
  while (v.game.status === 'running') {
    for (const side of ['ministry', 'virus'] as const) {
      const level = computers[side];
      const move = level && computerMove(v, side, level, rng);
      if (!move) continue;
      expect(applyVersusAction(v, move)).toMatchObject({ ok: true });
      moves.push(`${v.game.world.day} ${JSON.stringify(move)}`);
    }
    stepVersus(v);
  }
  return { ...scoreVersus(v), moves };
}

const average = (computers: Partial<Record<Side, Difficulty>>, side: Side) =>
  [1, 2, 3].reduce((sum, seed) => sum + play(computers, seed * 101)[side], 0) / 3;

describe('The computer player (FR-12)', () => {
  it('only makes moves that are possible, on every level and with every kind of disease', () => {
    for (const level of LEVELS) {
      for (const id of ['covid19', 'influenza', 'measles']) expect(play({ ministry: level, virus: level }, 7, id).moves.length).toBeGreaterThan(5);
    }
  }, 30_000);

  it('plays better on a harder level, on both sides', () => {
    const virus = LEVELS.map((level) => average({ ministry: 'normal', virus: level }, 'virus'));
    const ministry = LEVELS.map((level) => average({ ministry: level }, 'ministry'));
    expect(virus).toEqual([...virus].sort((a, b) => a - b));
    expect(ministry).toEqual([...ministry].sort((a, b) => a - b));
  }, 30_000);

  it('makes the same moves with the same random numbers, and others with different ones', () => {
    const first = play({ virus: 'normal' }, 5).moves;
    expect(play({ virus: 'normal' }, 5).moves).toEqual(first);
    expect(play({ virus: 'normal' }, 6).moves).not.toEqual(first);
  }, 30_000);
});

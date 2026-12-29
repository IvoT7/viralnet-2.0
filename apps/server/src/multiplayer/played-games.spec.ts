import type { PlayedGame } from './game-record.store.js';
import { viewFor } from './played-games.js';

const versus = (ministry: number, extra: Partial<PlayedGame> = {}): PlayedGame => ({
  id: 'g1',
  mode: 'versus',
  pathogen: 'covid19',
  createdAt: '2026-12-27T10:00:00.000Z',
  players: [
    { userId: 'ana', displayName: 'Ана', side: 'ministry', score: ministry },
    { userId: 'boris', displayName: 'Борис', side: 'virus', score: 1000 - ministry },
  ],
  voters: 0,
  ...extra,
});

describe('viewFor (multiplayer games on the profile, FR-02)', () => {
  it('shows each player their own side, score, result and opponent', () => {
    expect(viewFor('ana', versus(640))).toMatchObject({ side: 'ministry', score: 640, won: true, opponent: 'Борис', voters: null });
    expect(viewFor('boris', versus(640))).toMatchObject({ side: 'virus', score: 360, won: false, opponent: 'Ана' });
  });

  it('gives a tie to the Ministry, like the game does', () => {
    expect(viewFor('ana', versus(500))?.won).toBe(true);
    expect(viewFor('boris', versus(500))?.won).toBe(false);
  });

  it('still knows the result when the other account is gone', () => {
    const game = versus(300);
    expect(viewFor('boris', { ...game, players: game.players.slice(1) })).toMatchObject({ won: true, opponent: null });
  });

  it('has a result but no opponent against the computer', () => {
    const game = versus(640, { mode: 'computer' });
    expect(viewFor('ana', { ...game, players: game.players.slice(0, 1) })).toMatchObject({ mode: 'computer', won: true, opponent: null, voters: null });
  });

  it('has voters instead of a winner in audience mode', () => {
    const game = versus(700, { mode: 'audience', voters: 28 });
    expect(viewFor('ana', { ...game, players: game.players.slice(0, 1) })).toMatchObject({ won: null, opponent: null, voters: 28, score: 700 });
  });

  it('is nothing for somebody who did not play', () => {
    expect(viewFor('vesna', versus(640))).toBeNull();
  });
});

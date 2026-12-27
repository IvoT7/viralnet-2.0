import { describe, expect, it } from 'vitest';
import { applyVotes, countVotes, createGame, getPathogen, isVoteDay, rankCities, stepGame, VACCINE_DAY } from './index.js';

const newGame = () =>
  createGame({ disease: getPathogen('covid19'), originCityId: 'skopje', difficulty: 'normal', seed: 4 });

describe('audience mode', () => {
  it('counts the share of the mayors who voted for each measure', () => {
    const count = countVotes([['masks', 'testing'], ['masks'], [], ['masks', 'lockdown']]);
    expect(count.voters).toBe(4);
    const share = Object.fromEntries(count.measures.map((m) => [m.policyId, m.share]));
    expect(share).toMatchObject({ masks: 0.75, testing: 0.25, lockdown: 0.25, schools: 0 });
  });

  it('switches on what more than half want, and off what lost its majority', () => {
    const game = newGame();
    applyVotes(game, countVotes([['masks', 'testing'], ['masks', 'testing'], ['masks']]));
    expect(game.active).toMatchObject({ masks: true, testing: true, lockdown: false });

    // Exactly half is not a majority.
    const events = applyVotes(game, countVotes([['testing'], ['masks', 'testing']]));
    expect(game.active).toMatchObject({ masks: false, testing: true });
    expect(events.map((e) => `${e.type}:${e.policyId}`)).toEqual(['policy_off:masks']);
  });

  it('changes nothing when nobody has voted', () => {
    const game = newGame();
    applyVotes(game, countVotes([['masks']]));
    expect(applyVotes(game, countVotes([]))).toEqual([]);
    expect(game.active.masks).toBe(true);
  });

  it('starts vaccination at the first count after the vaccine is ready', () => {
    const game = newGame();
    const count = countVotes([['vaccination']]);
    applyVotes(game, count);
    expect(game.active.vaccination).toBe(false);
    while (game.world.day < VACCINE_DAY) stepGame(game);
    expect(isVoteDay(game.world.day)).toBe(true);
    applyVotes(game, count);
    expect(game.active.vaccination).toBe(true);
  });

  it('switches on the most popular measure first when there is little money', () => {
    const game = newGame();
    game.budget = 10;
    applyVotes(game, countVotes([['testing', 'hospitals'], ['testing', 'hospitals'], ['testing']]));
    expect(game.active).toMatchObject({ testing: true, hospitals: false });
  });

  it('ranks the cities by the share of people infected', () => {
    const game = newGame();
    const skopje = rankCities(game.world).find((r) => r.cityId === 'skopje')!;
    // On day 0 only Skopje has cases, so the other 19 share first place.
    expect(skopje.rank).toBe(20);
    expect(rankCities(game.world).filter((r) => r.rank === 1)).toHaveLength(19);
  });
});

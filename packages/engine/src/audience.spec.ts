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

    // Masks alone would be cheap enough, but the hospitals have more votes and need all the money.
    const poor = newGame();
    poor.budget = 12;
    const count = countVotes([['masks', 'hospitals'], ['masks', 'hospitals'], ['hospitals']]);
    expect(applyVotes(poor, count).map((e) => e.policyId)).toEqual(['hospitals']);
    // Starting both would make the country bankrupt the next day, and then everything stops.
    expect(stepGame(poor).map((e) => e.type)).not.toContain('bankrupt');
    expect(poor.active).toMatchObject({ hospitals: true, masks: false });
  });

  it('counts the votes on day 0, 10, 20…', () => {
    expect([0, 1, 9, 10, 11, 20].map(isVoteDay)).toEqual([true, false, false, true, false, true]);
  });

  it('has a share of 0 for every measure when nobody has voted', () => {
    expect(countVotes([]).measures.map((m) => m.share)).toEqual(Array(9).fill(0));
  });

  it('ranks the cities by the share of people infected', () => {
    const game = newGame();
    const skopje = rankCities(game.world).find((r) => r.cityId === 'skopje')!;
    // On day 0 only Skopje has cases, so the other 19 share first place.
    expect(skopje.rank).toBe(20);
    expect(rankCities(game.world).filter((r) => r.rank === 1)).toHaveLength(19);

    // The same number of people is a bigger share of a small city.
    const [big, small] = [...game.world.cities].sort((a, b) => b.population - a.population).filter((_, i, all) => i === 0 || i === all.length - 1);
    for (const city of [big, small]) Object.assign(city, { cumulativeInfected: 1000, D: 7 });
    expect(rankCities(game.world).slice(-2)).toEqual([
      { cityId: big.id, rank: 19, infectedShare: 1000 / big.population, deaths: 7 },
      { cityId: small.id, rank: 20, infectedShare: 1000 / small.population, deaths: 7 },
    ]);
  });
});

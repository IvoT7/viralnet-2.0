import { describe, expect, it } from 'vitest';
import {
  applyVersusAction,
  createVersus,
  dailyChallenge,
  type GameConfig,
  type GameMove,
  getPathogen,
  replayGame,
  scoreGame,
  scoreVersus,
  simulate,
  stepVersus,
} from './index.js';

/**
 * Games that were played before must play out the same tomorrow (FR-10). The leaderboard keeps only the
 * moves, so a change in the rules, the diseases, the cities or the order of the random numbers makes the
 * saved games impossible to watch, and it changes the daily challenge of every day.
 *
 * When a test here fails and you did NOT mean to change that, your change is the bug. When you did mean it,
 * write the new numbers here and say it in the pull request.
 */
function play(disease: string, setup: Omit<GameConfig, 'disease'>, moves: GameMove[] = []) {
  const result = replayGame({ ...setup, disease: getPathogen(disease) }, moves);
  if (!result.ok) throw new Error(result.reason);
  const news = result.game.log.map((e) => `${e.day} ${e.variant ?? e.type}`);
  return { ...scoreGame(result.game), end: result.game.endReason, news: news.join(', ') };
}

describe('Saved games play out the same after every change (FR-10)', () => {
  it('COVID-19 with measures and vaccines', () => {
    const moves: GameMove[] = [
      { day: 3, policyId: 'masks' },
      { day: 3, policyId: 'campaign' },
      { day: 25, policyId: 'lockdown' },
      { day: 55, policyId: 'lockdown' },
      { day: 60, policyId: 'vaccination' },
      { day: 90, policyId: 'hospitals' },
    ];
    expect(play('covid19', { originCityId: 'skopje', difficulty: 'normal', seed: 42 }, moves)).toMatchInlineSnapshot(`
      {
        "baselineDeaths": 27072,
        "baselineInfected": 1307908,
        "budgetLeft": 27,
        "days": 180,
        "deaths": 7568,
        "end": "time",
        "grade": "C",
        "infected": 598119,
        "livesSaved": 19504,
        "news": "0 outbreak_start, 3 policy_on, 3 policy_on, 16 first_case, 19 first_case, 22 first_case, 24 first_case, 25 policy_on, 27 infected_milestone, 34 first_case, 44 first_case, 49 first_case, 55 policy_off, 60 vaccine_ready, 60 first_case, 60 policy_on, 61 first_case, 61 first_case, 71 first_case, 72 first_case, 74 first_case, 76 first_case, 77 first_case, 77 deaths_milestone, 80 infected_milestone, 86 first_case, 90 first_case, 90 policy_on, 91 first_case, 99 first_case, 108 deaths_milestone, 115 bankrupt, 117 infected_milestone, 126 hospitals_full, 134 hospitals_full, 145 hospitals_full, 145 infected_milestone, 145 deaths_milestone, 147 deadly, 148 hospitals_full, 149 hospitals_full, 151 hospitals_full, 154 hospitals_full, 159 hospitals_full, 164 hospitals_full, 167 hospitals_full, 168 deaths_milestone, 169 hospitals_full, 169 hospitals_full, 170 hospitals_full, 171 hospitals_full, 173 hospitals_full, 176 hospitals_full, 177 hospitals_full, 179 hospitals_full, 180 game_over",
        "score": 520,
        "trust": 43,
      }
    `);
  });

  it('a virus that mutates three times and escapes the vaccine (FR-09)', () => {
    const moves: GameMove[] = [
      { day: 5, policyId: 'masks' },
      { day: 60, policyId: 'vaccination' },
    ];
    expect(play('covid19', { originCityId: 'skopje', difficulty: 'normal', seed: 18 }, moves)).toMatchInlineSnapshot(`
      {
        "baselineDeaths": 19506,
        "baselineInfected": 1306882,
        "budgetLeft": 250,
        "days": 180,
        "deaths": 15689,
        "end": "time",
        "grade": "D",
        "infected": 1134420,
        "livesSaved": 3817,
        "news": "0 outbreak_start, 5 policy_on, 10 first_case, 10 first_case, 17 first_case, 23 infected_milestone, 30 first_case, 31 first_case, 32 first_case, 39 first_case, 40 first_case, 40 first_case, 41 first_case, 44 first_case, 44 first_case, 46 first_case, 47 first_case, 49 infected_milestone, 54 deaths_milestone, 56 first_case, 56 first_case, 56 first_case, 56 first_case, 59 first_case, 60 vaccine_ready, 60 policy_on, 61 contagious, 73 infected_milestone, 76 deaths_milestone, 79 hospitals_full, 88 hospitals_full, 89 hospitals_full, 90 infected_milestone, 94 deaths_milestone, 96 hospitals_full, 97 hospitals_full, 103 hospitals_full, 103 infected_milestone, 104 hospitals_full, 106 hospitals_full, 110 escape, 111 hospitals_full, 111 hospitals_full, 112 hospitals_full, 112 hospitals_full, 112 hospitals_full, 113 hospitals_full, 114 hospitals_full, 115 hospitals_full, 115 deaths_milestone, 116 hospitals_full, 118 hospitals_full, 120 hospitals_full, 125 hospitals_full, 141 peak_passed, 143 hospitals_recovered, 149 hospitals_recovered, 151 hospitals_recovered, 154 deadly, 157 hospitals_recovered, 158 hospitals_recovered, 162 hospitals_recovered, 163 hospitals_recovered, 166 hospitals_recovered, 170 hospitals_recovered, 170 hospitals_recovered, 171 hospitals_recovered, 171 hospitals_recovered, 171 hospitals_recovered, 173 hospitals_recovered, 173 hospitals_recovered, 174 hospitals_recovered, 174 hospitals_recovered, 177 hospitals_recovered, 180 hospitals_recovered, 180 game_over",
        "score": 201,
        "trust": 33,
      }
    `);
  });

  it('measles without any measure', () => {
    expect(play('measles', { originCityId: 'ohrid', difficulty: 'easy', seed: 7 })).toMatchInlineSnapshot(`
      {
        "baselineDeaths": 7154,
        "baselineInfected": 1388760,
        "budgetLeft": 4000,
        "days": 180,
        "deaths": 7759,
        "end": "time",
        "grade": "D",
        "infected": 1388760,
        "livesSaved": 0,
        "news": "0 outbreak_start, 1 first_case, 1 first_case, 4 first_case, 7 first_case, 11 infected_milestone, 14 first_case, 15 first_case, 16 first_case, 16 first_case, 17 first_case, 19 first_case, 19 infected_milestone, 20 first_case, 20 first_case, 21 hospitals_full, 21 first_case, 22 first_case, 22 first_case, 24 first_case, 24 first_case, 28 first_case, 28 deaths_milestone, 29 first_case, 29 infected_milestone, 30 hospitals_full, 39 hospitals_full, 39 deaths_milestone, 44 hospitals_full, 44 hospitals_full, 45 hospitals_full, 45 hospitals_full, 45 infected_milestone, 47 hospitals_full, 49 hospitals_full, 49 hospitals_full, 49 hospitals_full, 50 hospitals_full, 50 hospitals_full, 51 hospitals_full, 51 hospitals_full, 51 infected_milestone, 52 hospitals_full, 52 hospitals_full, 53 hospitals_full, 54 hospitals_full, 55 hospitals_full, 57 deaths_milestone, 60 vaccine_ready, 68 peak_passed, 73 hospitals_recovered, 76 deaths_milestone, 78 deadly, 82 hospitals_recovered, 91 hospitals_recovered, 96 hospitals_recovered, 96 hospitals_recovered, 96 hospitals_recovered, 97 hospitals_recovered, 99 hospitals_recovered, 101 hospitals_recovered, 101 hospitals_recovered, 101 hospitals_recovered, 102 hospitals_recovered, 102 hospitals_recovered, 103 hospitals_recovered, 103 hospitals_recovered, 104 hospitals_recovered, 104 hospitals_recovered, 105 hospitals_recovered, 106 hospitals_recovered, 107 hospitals_recovered, 180 game_over",
        "score": 298,
        "trust": 49,
      }
    `);
  });

  it('a lockdown until the government falls', () => {
    const moves: GameMove[] = [
      { day: 0, policyId: 'lockdown' },
      { day: 0, policyId: 'travel' },
    ];
    expect(play('ebola', { originCityId: 'bitola', difficulty: 'hard', seed: 2026 }, moves)).toMatchInlineSnapshot(`
      {
        "baselineDeaths": 15810,
        "baselineInfected": 45210,
        "budgetLeft": 7,
        "days": 51,
        "deaths": 58,
        "end": "trust",
        "grade": "F",
        "infected": 224,
        "livesSaved": 15752,
        "news": "0 outbreak_start, 0 policy_on, 0 policy_on, 4 first_case, 8 deaths_milestone, 23 trust_low, 33 first_case, 40 first_case, 51 game_over",
        "score": 598,
        "trust": 0,
      }
    `);
  });

  it('a game of Virus vs Ministry (FR-12)', () => {
    const v = createVersus({ disease: getPathogen('sars'), originCityId: 'tetovo', difficulty: 'normal', seed: 11 });
    while (v.game.status === 'running') {
      const { day } = v.game.world;
      if (day === 0) applyVersusAction(v, { side: 'virus', type: 'outbreak', cityId: 'strumica' });
      if (day === 10) applyVersusAction(v, { side: 'ministry', type: 'policy', policyId: 'testing' });
      if (day === 70) applyVersusAction(v, { side: 'virus', type: 'mutate', kind: 'contagious' });
      stepVersus(v);
    }
    expect({ ...scoreVersus(v), points: v.virusPoints, deaths: scoreGame(v.game).deaths }).toMatchInlineSnapshot(`
      {
        "deaths": 331800,
        "ministry": 165,
        "points": 824,
        "virus": 835,
        "winner": "virus",
      }
    `);
  });

  it('the daily challenge of one day', () => {
    expect(dailyChallenge('2026-12-27')).toMatchInlineSnapshot(`
      {
        "date": "2026-12-27",
        "difficulty": "normal",
        "originCityId": "ohrid",
        "pathogenId": "sars",
        "seed": 643778683,
      }
    `);
    expect(dailyChallenge('2027-06-01')).toMatchInlineSnapshot(`
      {
        "date": "2027-06-01",
        "difficulty": "normal",
        "originCityId": "kavadarci",
        "pathogenId": "sars",
        "seed": 504127475,
      }
    `);
  });

  it('a shared scenario from the Lab (FR-07)', () => {
    const { series } = simulate({
      population: 100_000,
      initialInfected: 10,
      initialImmune: 5000,
      days: 200,
      disease: getPathogen('covid19'),
      interventions: [
        { id: 'a', type: 'masks', startDay: 20, endDay: 90 },
        { id: 'b', type: 'vaccination', startDay: 60, endDay: 200 },
      ],
      seed: 7,
    });
    const { S, R, D, I } = series;
    expect({ S: S.at(-1), R: R.at(-1), D: D.at(-1), sick: [50, 100, 150].map((day) => I[day]) }).toMatchInlineSnapshot(`
      {
        "D": 363,
        "R": 92379,
        "S": 7200,
        "sick": [
          328,
          6093,
          2139,
        ],
      }
    `);
  });
});

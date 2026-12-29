import { describe, expect, it } from 'vitest';
import { CITIES } from './cities.js';
import { dailyChallenge, dailyDate, dayBefore, isDailyDate } from './daily.js';
import { createGame } from './game.js';
import { getPathogen } from './pathogens.js';

/** 60 days in a row, newest first. */
const days = Array.from({ length: 59 }).reduce<string[]>((list) => [...list, dayBefore(list[list.length - 1])], ['2027-01-20']);

describe('daily challenge', () => {
  it('is the same for everybody on one day and changes the next day', () => {
    expect(dailyChallenge('2026-12-27')).toEqual(dailyChallenge('2026-12-27'));
    expect(new Set(days.map((d) => dailyChallenge(d).seed)).size).toBe(days.length);
  });

  it('uses many cities and every disease except the flu', () => {
    const list = days.map(dailyChallenge);
    expect(new Set(list.map((c) => c.pathogenId))).toEqual(new Set(['covid19', 'measles', 'sars', 'ebola', 'alphax']));
    expect(new Set(list.map((c) => c.originCityId)).size).toBeGreaterThan(CITIES.length / 2);
  });

  it('is always a real outbreak when nobody does anything', () => {
    for (const d of days.slice(0, 15)) {
      const c = dailyChallenge(d);
      const game = createGame({ ...c, disease: getPathogen(c.pathogenId) });
      expect(game.baseline.deaths, d).toBeGreaterThan(1000);
    }
  });

  it('starts at midnight in Macedonia, in winter and in summer', () => {
    expect(dailyDate(new Date('2026-12-27T22:59:00Z'))).toBe('2026-12-27');
    expect(dailyDate(new Date('2026-12-27T23:00:00Z'))).toBe('2026-12-28');
    expect(dailyDate(new Date('2026-07-01T22:00:00Z'))).toBe('2026-07-02');
  });

  it('knows the day before and which dates are real', () => {
    expect(dayBefore('2027-01-01')).toBe('2026-12-31');
    expect(isDailyDate('2026-12-27')).toBe(true);
    for (const bad of ['2026-02-30', '2026-13-01', '27.12.2026', '', undefined, 20261227, ['2026-12-27'], '2026-12-27T00:00:00.000Z']) {
      expect(isDailyDate(bad), JSON.stringify(bad)).toBe(false);
    }
  });
});

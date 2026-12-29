import { TestBed } from '@angular/core/testing';
import { createGame, type GameEvent, getPathogen, POLICIES, stepGame, togglePolicy } from '@viralnet/engine';
import { I18n } from '../../core/i18n/i18n';
import { newsText } from './news-text';

describe('newsText', () => {
  const i18n = () => TestBed.inject(I18n);

  it.each(['mk', 'en'] as const)('every news item of whole games is a complete sentence (%s)', (lang) => {
    i18n().set(lang);
    const seen = new Set<string>();
    for (let seed = 1; seed <= 6; seed++) {
      const game = createGame({ disease: getPathogen('covid19'), originCityId: 'skopje', difficulty: 'hard', seed });
      const events: GameEvent[] = [...game.log];
      while (game.status === 'running') {
        for (const p of POLICIES) {
          if (seed % 2 && game.world.day % 45 === 10) {
            const result = togglePolicy(game, p.id);
            if (result.ok) events.push(result.event);
          }
        }
        events.push(...stepGame(game));
      }
      for (const e of events) {
        const text = newsText(i18n(), e);
        // A missing translation shows its key, and a missing value leaves the {placeholder}.
        expect(text, JSON.stringify(e)).not.toMatch(/news\.|variant\.|policy\.|[{}]|undefined|NaN/);
        expect(text.length).toBeGreaterThan(5);
        seen.add(e.type);
      }
    }
    expect(seen.size).toBeGreaterThan(5);
  });

  it('says how many people lost their protection to an escape variant', () => {
    i18n().set('en');
    const event = { day: 90, type: 'mutation', variant: 'escape', value: 1 } as GameEvent;
    expect(newsText(i18n(), { ...event, count: 1234 })).toMatch(/1.?234/);
    expect(newsText(i18n(), { ...event, count: 0 })).not.toMatch(/\d/);
  });
});

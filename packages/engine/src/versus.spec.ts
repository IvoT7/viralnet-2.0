import { describe, expect, it } from 'vitest';
import { getPathogen, MUTATION_RULES, nationalTotals } from './index.js';
import { applyVersusAction, createVersus, scoreVersus, stepVersus, VIRUS_RULES, type VersusState } from './versus.js';

const config = { disease: getPathogen('covid19'), originCityId: 'skopje', difficulty: 'normal' as const, seed: 5 };

function playUntil(v: VersusState, day: number) {
  while (v.game.world.day < day && v.game.status === 'running') stepVersus(v);
}

describe('Virus vs Ministry (FR-12)', () => {
  it('has no random mutations: only the Virus player mutates the virus', () => {
    const v = createVersus(config);
    playUntil(v, 180);
    expect(v.game.variants).toEqual([]);
    expect(v.game.log.some((e) => e.type === 'mutation')).toBe(false);
  });

  it('gives the Virus points every day, more when it spreads', () => {
    const v = createVersus(config);
    expect(v.virusPoints).toBe(VIRUS_RULES.startPoints);
    stepVersus(v);
    expect(v.virusPoints).toBeGreaterThanOrEqual(VIRUS_RULES.startPoints + VIRUS_RULES.pointsPerDay);
    const before = v.virusPoints;
    playUntil(v, 60);
    const perDay = (v.virusPoints - before) / 59;
    expect(perDay).toBeGreaterThan(VIRUS_RULES.pointsPerDay);
    expect(perDay).toBeLessThanOrEqual(VIRUS_RULES.maxPointsPerDay);
  });

  it('starts an outbreak in the chosen city for points', () => {
    const v = createVersus(config);
    const ohrid = () => v.game.world.cities.find((c) => c.id === 'ohrid')!;
    const result = applyVersusAction(v, { side: 'virus', type: 'outbreak', cityId: 'ohrid' });
    expect(result.ok).toBe(true);
    expect(ohrid().I).toBe(VIRUS_RULES.outbreakSize);
    expect(ohrid().firstCaseDay).toBe(0);
    expect(v.virusPoints).toBe(VIRUS_RULES.startPoints - VIRUS_RULES.outbreakCost);
    expect(v.game.log.at(-1)).toMatchObject({ type: 'virus_outbreak', cityId: 'ohrid', value: VIRUS_RULES.outbreakSize });
    const t = nationalTotals(v.game.world);
    expect(t.S + t.E + t.I + t.R + t.D).toBe(t.population);

    expect(applyVersusAction(v, { side: 'virus', type: 'outbreak', cityId: 'ohrid' })).toEqual({ ok: false, reason: 'points' });
    expect(applyVersusAction(v, { side: 'virus', type: 'outbreak', cityId: 'paris' })).toEqual({ ok: false, reason: 'unknown' });
  });

  it('lets the Virus choose a mutation once, from the mutation day on', () => {
    const v = createVersus(config);
    v.virusPoints = 1000;
    expect(applyVersusAction(v, { side: 'virus', type: 'mutate', kind: 'deadly' })).toEqual({ ok: false, reason: 'too_early' });
    playUntil(v, MUTATION_RULES.firstDay);
    const ifr = v.game.world.disease.ifr;
    expect(applyVersusAction(v, { side: 'virus', type: 'mutate', kind: 'deadly' }).ok).toBe(true);
    expect(v.game.world.disease.ifr).toBeGreaterThan(ifr);
    expect(v.game.variants.map((x) => x.kind)).toEqual(['deadly']);
    expect(applyVersusAction(v, { side: 'virus', type: 'mutate', kind: 'deadly' })).toEqual({ ok: false, reason: 'used' });
    v.virusPoints = 0;
    expect(applyVersusAction(v, { side: 'virus', type: 'mutate', kind: 'contagious' })).toEqual({ ok: false, reason: 'points' });
  });

  it('lets the Ministry use the same measures as in the solo game', () => {
    const v = createVersus(config);
    expect(applyVersusAction(v, { side: 'ministry', type: 'policy', policyId: 'masks' }).ok).toBe(true);
    expect(v.game.active.masks).toBe(true);
    expect(applyVersusAction(v, { side: 'ministry', type: 'policy', policyId: 'vaccination' })).toEqual({ ok: false, reason: 'locked' });
  });

  it('refuses every move once the game is over, and scores both sides out of 1000', () => {
    const v = createVersus(config);
    playUntil(v, 999);
    expect(applyVersusAction(v, { side: 'ministry', type: 'policy', policyId: 'masks' })).toEqual({ ok: false, reason: 'over' });
    const score = scoreVersus(v);
    expect(score.ministry + score.virus).toBe(1000);
    expect(score.winner).toBe(score.ministry >= score.virus ? 'ministry' : 'virus');
  });

  it('gives the win to the Virus when the government falls, so losing on purpose does not pay', () => {
    const v = createVersus(config);
    for (const policyId of ['lockdown', 'masks', 'distancing', 'schools', 'travel'] as const) {
      applyVersusAction(v, { side: 'ministry', type: 'policy', policyId });
    }
    playUntil(v, 999);
    expect(v.game.endReason).toBe('trust');
    expect(v.game.world.day).toBeLessThan(60);
    const score = scoreVersus(v);
    expect(score.winner).toBe('virus');
    expect(score.ministry + score.virus).toBe(1000);
  });

  it('an active Virus does better than a passive one against the same Ministry', () => {
    const passive = createVersus(config);
    const active = createVersus(config);
    for (const v of [passive, active]) applyVersusAction(v, { side: 'ministry', type: 'policy', policyId: 'masks' });
    const cities = ['bitola', 'ohrid', 'strumica', 'tetovo', 'stip', 'gevgelija'];
    let next = 0;
    while (active.game.status === 'running') {
      if (active.virusPoints >= VIRUS_RULES.outbreakCost && next < cities.length) {
        applyVersusAction(active, { side: 'virus', type: 'outbreak', cityId: cities[next++] });
      }
      if (active.game.world.day >= MUTATION_RULES.firstDay && active.virusPoints >= VIRUS_RULES.mutationCost) {
        applyVersusAction(active, { side: 'virus', type: 'mutate', kind: 'contagious' });
      }
      stepVersus(active);
    }
    playUntil(passive, 999);
    expect(scoreVersus(active).virus).toBeGreaterThan(scoreVersus(passive).virus);
  });
});

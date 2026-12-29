import { decodeShared, encodeShared, type SharedScenario } from './share-link';

const scenario: SharedScenario = {
  p: 'covid19', r0: 2.8, inc: 5, inf: 7, ifr: 0.6, pop: 1_840_000, i0: 20, im: 12, d: 365, n: 50, seed: 42,
  iv: [['masks', 10, 220], ['lockdown', 25, 85]],
};

describe('Share links (FR-07)', () => {
  it('gives back exactly the same scenario, from text that is safe in an address', () => {
    for (let seed = 0; seed < 300; seed++) {
      const wanted = { ...scenario, seed, r0: seed / 7, pop: 1000 + seed * 977 };
      const text = encodeShared(wanted);
      expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(decodeShared(text)).toEqual(wanted);
    }
  });

  it('throws on a link that was cut or changed', () => {
    expect(() => decodeShared(encodeShared(scenario).slice(0, 40))).toThrow();
    expect(() => decodeShared('%%%')).toThrow();
  });
});

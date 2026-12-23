import { CHART_COLORS, MAP_COLORS } from './theme';

describe('theme colours', () => {
  it('has the same chart and map colours for both themes', () => {
    expect(Object.keys(CHART_COLORS.light).sort()).toEqual(Object.keys(CHART_COLORS.dark).sort());
    expect(Object.keys(MAP_COLORS.light).sort()).toEqual(Object.keys(MAP_COLORS.dark).sort());
  });

  it('gives deck.gl valid RGB(A) colours on the map', () => {
    for (const theme of ['dark', 'light'] as const) {
      for (const value of Object.values(MAP_COLORS[theme])) {
        if (!Array.isArray(value)) continue;
        expect([3, 4]).toContain(value.length);
        for (const channel of value) {
          expect(Number.isInteger(channel)).toBe(true);
          expect(channel).toBeGreaterThanOrEqual(0);
          expect(channel).toBeLessThanOrEqual(255);
        }
      }
    }
  });
});

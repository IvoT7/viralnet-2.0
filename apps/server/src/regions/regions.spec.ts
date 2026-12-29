import { CITIES, DEFAULT_MOBILITY } from '@viralnet/engine';
import { regionLinkRows, regionRows } from './regions.js';

describe('regions from the engine (FR-08)', () => {
  it('has one row per city with hospital beds like the game', () => {
    const rows = regionRows();
    expect(rows).toHaveLength(CITIES.length);
    expect(rows[0]).toEqual({ slug: 'skopje', name: 'Skopje', population: 526_502, hospitalBeds: 632 });
    expect(new Set(rows.map((r) => r.name)).size).toBe(rows.length);
  });

  it('turns the gravity model into people travelling per day', () => {
    const links = regionLinkRows();
    expect(links.every((l) => l.from !== l.to && l.dailyTravel > 0)).toBe(true);
    // Everyone who travels from Skopje goes somewhere: the row adds up to 2% of its people (give or take rounding).
    const fromSkopje = links.filter((l) => l.from === 'skopje').reduce((sum, l) => sum + l.dailyTravel, 0);
    expect(Math.abs(fromSkopje - 526_502 * DEFAULT_MOBILITY)).toBeLessThan(CITIES.length);
    // Skopje's biggest link is to its neighbour Kumanovo or Tetovo, not to far-away Debar.
    const top = links.filter((l) => l.from === 'skopje').sort((a, b) => b.dailyTravel - a.dailyTravel)[0];
    expect(['kumanovo', 'tetovo']).toContain(top.to);
  });
});

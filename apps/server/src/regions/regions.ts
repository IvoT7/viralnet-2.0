import { CITIES, type City, DEFAULT_BEDS_PER_1000, DEFAULT_MOBILITY, gravityMatrix } from '@viralnet/engine';
import type { PrismaClient } from '../database/prisma.js';

export interface RegionRow {
  slug: string;
  name: string;
  population: number;
  hospitalBeds: number;
}

export interface RegionLinkRow {
  from: string;
  to: string;
  /** People who travel from `from` to `to` on a normal day. */
  dailyTravel: number;
}

/** The engine's cities as rows of table `regions` (same beds per 1,000 people as the game). */
export function regionRows(cities: readonly City[] = CITIES): RegionRow[] {
  return cities.map((city) => ({
    slug: city.id,
    name: city.name.en,
    population: city.population,
    hospitalBeds: Math.round((city.population / 1000) * DEFAULT_BEDS_PER_1000),
  }));
}

/** Daily travel between the cities from the engine's gravity model (table `region_links`). */
export function regionLinkRows(cities: readonly City[] = CITIES): RegionLinkRow[] {
  const matrix = gravityMatrix(cities);
  const links: RegionLinkRow[] = [];
  cities.forEach((from, i) => {
    cities.forEach((to, j) => {
      const dailyTravel = Math.round(from.population * DEFAULT_MOBILITY * matrix[i][j]);
      if (dailyTravel > 0) links.push({ from: from.id, to: to.id, dailyTravel });
    });
  });
  return links;
}

/**
 * Makes `regions` and `region_links` match the engine's cities, like `pathogens` matches the
 * presets. Safe on every start: rows are found by slug, and only links between engine cities
 * are rewritten, so regions an admin adds (no slug) stay as they are.
 */
export async function syncRegions(prisma: PrismaClient, cities: readonly City[] = CITIES): Promise<{ regions: number; links: number }> {
  const rows = regionRows(cities);
  const links = regionLinkRows(cities);
  return prisma.$transaction(async (tx) => {
    const ids = new Map<string, number>();
    for (const row of rows) {
      const { slug, ...data } = row;
      const saved = await tx.region.upsert({ where: { slug }, create: row, update: data });
      ids.set(slug, saved.id);
    }
    const engineIds = [...ids.values()];
    await tx.regionLink.deleteMany({ where: { fromRegionId: { in: engineIds }, toRegionId: { in: engineIds } } });
    await tx.regionLink.createMany({
      data: links.map((link) => ({
        fromRegionId: ids.get(link.from)!,
        toRegionId: ids.get(link.to)!,
        dailyTravel: link.dailyTravel,
      })),
    });
    return { regions: rows.length, links: links.length };
  });
}

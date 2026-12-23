import type { PrismaClient } from '../database/prisma.js';
import type { Region } from '../generated/prisma/client.js';
import type { RegionInput, RegionRow, RegionStore } from './region.store.js';

/** PostgreSQL regions (table `regions`). The engine's cities are kept in sync by RegionsSync on start. */
export class PrismaRegionStore implements RegionStore {
  readonly kind = 'postgres' as const;

  constructor(private readonly prisma: PrismaClient) {}

  async list(): Promise<RegionRow[]> {
    const rows = await this.prisma.region.findMany({ orderBy: { id: 'asc' } });
    return rows.map(toRow).sort((a, b) => Number(b.slug !== null) - Number(a.slug !== null));
  }

  async find(id: number): Promise<RegionRow | null> {
    const row = await this.prisma.region.findUnique({ where: { id } });
    return row ? toRow(row) : null;
  }

  async create(data: RegionInput): Promise<RegionRow> {
    return toRow(await this.prisma.region.create({ data }));
  }

  async update(id: number, data: RegionInput): Promise<RegionRow> {
    return toRow(await this.prisma.region.update({ where: { id }, data }));
  }

  /** Its travel links go with it (onDelete: Cascade). */
  async delete(id: number): Promise<void> {
    await this.prisma.region.deleteMany({ where: { id } });
  }
}

function toRow(row: Region): RegionRow {
  return { id: row.id, slug: row.slug, name: row.name, population: row.population, hospitalBeds: row.hospitalBeds };
}

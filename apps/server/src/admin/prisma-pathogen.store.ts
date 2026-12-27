import type { PrismaClient } from '../database/prisma.js';
import type { Pathogen } from '../generated/prisma/client.js';
import { type PathogenInput, type PathogenRow, type PathogenStore, PRESET_SLUGS } from './pathogen.store.js';

/** PostgreSQL pathogens (table `pathogens`). The presets are kept in sync by PrismaScenarioStore on start. */
export class PrismaPathogenStore implements PathogenStore {
  readonly kind = 'postgres' as const;

  constructor(private readonly prisma: PrismaClient) {}

  async list(): Promise<PathogenRow[]> {
    const rows = await this.prisma.pathogen.findMany({ orderBy: { id: 'asc' } });
    return rows.map(toRow).sort((a, b) => Number(b.preset) - Number(a.preset));
  }

  async find(id: number): Promise<PathogenRow | null> {
    const row = await this.prisma.pathogen.findUnique({ where: { id } });
    return row ? toRow(row) : null;
  }

  async create(slug: string, data: PathogenInput): Promise<PathogenRow> {
    return toRow(await this.prisma.pathogen.create({ data: { slug, ...data } }));
  }

  async update(id: number, data: PathogenInput): Promise<PathogenRow> {
    return toRow(await this.prisma.pathogen.update({ where: { id }, data }));
  }

  async delete(id: number): Promise<void> {
    await this.prisma.pathogen.deleteMany({ where: { id } });
  }
}

function toRow(row: Pathogen): PathogenRow {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    beta: row.beta,
    incubationDays: row.incubationDays,
    infectiousDays: row.infectiousDays,
    mortalityRate: row.mortalityRate,
    preset: PRESET_SLUGS.has(row.slug),
  };
}

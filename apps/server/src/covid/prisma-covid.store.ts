import type { PrismaClient } from '../database/prisma.js';
import type { CovidDay, CovidStore } from './covid.store.js';

/** PostgreSQL store for the real COVID-19 numbers (table `covid_daily`). */
export class PrismaCovidStore implements CovidStore {
  readonly kind = 'postgres' as const;

  constructor(private readonly prisma: PrismaClient) {}

  count(country: string): Promise<number> {
    return this.prisma.covidDaily.count({ where: { country } });
  }

  async list(country: string): Promise<CovidDay[]> {
    const rows = await this.prisma.covidDaily.findMany({ where: { country }, orderBy: { date: 'asc' } });
    return rows.map((row) => ({
      country: row.country,
      date: row.date.toISOString().slice(0, 10),
      newCases: row.newCases,
      totalCases: row.totalCases,
      deaths: row.deaths,
    }));
  }

  async replace(country: string, days: readonly CovidDay[]): Promise<void> {
    // One transaction: readers see either the old rows or the new ones, never half.
    await this.prisma.$transaction([
      this.prisma.covidDaily.deleteMany({ where: { country } }),
      this.prisma.covidDaily.createMany({
        data: days.map((day) => ({
          country,
          date: new Date(`${day.date}T00:00:00Z`),
          newCases: day.newCases,
          totalCases: day.totalCases,
          deaths: day.deaths,
        })),
      }),
    ]);
  }
}

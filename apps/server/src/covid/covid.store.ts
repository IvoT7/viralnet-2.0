/** One row of table `covid_daily`: what was reported for a country on one day. */
export interface CovidDay {
  /** ISO 3166 alpha-3 code, e.g. "MKD". */
  country: string;
  /** YYYY-MM-DD */
  date: string;
  newCases: number;
  totalCases: number;
  /** New deaths reported that day. */
  deaths: number;
}

/**
 * Where the real COVID-19 numbers are kept (module M5). PostgreSQL through Prisma when
 * DATABASE_URL is set, otherwise in memory, like the other stores.
 */
export interface CovidStore {
  readonly kind: 'postgres' | 'memory';
  /** How many days are stored for the country. */
  count(country: string): Promise<number>;
  /** The country's days, oldest first. */
  list(country: string): Promise<CovidDay[]>;
  /** Replaces all of the country's days with `days` in one step. */
  replace(country: string, days: readonly CovidDay[]): Promise<void>;
}

/** Nest injection token for the active CovidStore. */
export const COVID_STORE = Symbol('COVID_STORE');

export class InMemoryCovidStore implements CovidStore {
  readonly kind = 'memory' as const;
  private readonly byCountry = new Map<string, CovidDay[]>();

  async count(country: string): Promise<number> {
    return this.byCountry.get(country)?.length ?? 0;
  }

  async list(country: string): Promise<CovidDay[]> {
    return (this.byCountry.get(country) ?? []).map((day) => ({ ...day }));
  }

  async replace(country: string, days: readonly CovidDay[]): Promise<void> {
    const dates = new Set(days.map((d) => d.date));
    if (dates.size !== days.length) throw new Error('Two rows have the same date');
    const sorted = days.map((day) => ({ ...day, country })).sort((a, b) => a.date.localeCompare(b.date));
    this.byCountry.set(country, sorted);
  }
}

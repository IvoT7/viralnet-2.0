import { readFile } from 'node:fs/promises';
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { type BetaEstimate, estimateBeta, getPathogen, type LocalizedText, MAX_IMMUNE_SHARE } from '@viralnet/engine';
import { COVID_STORE, type CovidStore } from './covid.store.js';
import {
  COVID_COUNTRIES,
  COVID_SOURCE,
  type CovidCountry,
  type CovidWeek,
  parseOwidCsv,
  toWeeks,
} from './covid-data.js';

export interface CovidSeries {
  country: string;
  name: LocalizedText;
  population: number;
  source: typeof COVID_SOURCE;
  /** First and last week in `weeks` (Sundays). */
  from: string;
  to: string;
  totalCases: number;
  totalDeaths: number;
  weeks: CovidWeek[];
}

export interface CovidEstimate extends BetaEstimate {
  country: string;
  from: string;
  to: string;
  incubationDays: number;
  infectiousDays: number;
}

export interface ImportResult {
  country: string;
  days: number;
  weeks: number;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** The COVID-19 preset supplies the default incubation and infectious periods. */
const COVID = getPathogen('covid19');

/**
 * M5 real data (FR-14, FR-15): imports Our World in Data's numbers into `covid_daily`,
 * serves them by week and estimates β from a growing wave with the shared engine.
 */
@Injectable()
export class CovidService implements OnApplicationBootstrap {
  private readonly logger = new Logger('Covid');
  /** Weekly series per country; the data is final, so it is read from the database once. */
  private readonly cache = new Map<string, CovidSeries>();

  constructor(@Inject(COVID_STORE) private readonly store: CovidStore) {}

  /** On the first start after a deploy (empty table), imports the bundled CSV files. */
  async onApplicationBootstrap(): Promise<void> {
    for (const country of COVID_COUNTRIES) {
      try {
        if ((await this.store.count(country.code)) > 0) continue;
        const result = await this.importSnapshot(country.code);
        this.logger.log(`Imported ${result.days} days (${result.weeks} weeks) of COVID-19 data for ${country.code}`);
      } catch (error) {
        // The rest of the API keeps working; /api/covid answers 404 until an admin imports again.
        this.logger.error(`Could not import COVID-19 data for ${country.code}: ${String(error)}`);
      }
    }
  }

  countries() {
    return COVID_COUNTRIES.map(({ code, name, population }) => ({ code, name, population }));
  }

  /** Reads the country's CSV file from apps/server/data/covid/ and replaces its rows. */
  async importSnapshot(code: string): Promise<ImportResult> {
    const country = this.country(code);
    const text = await readFile(new URL(`../../data/covid/${country.file}`, import.meta.url), 'utf8');
    const days = parseOwidCsv(text, country.location, country.code);
    if (days.length === 0) throw new BadRequestException(`No rows for ${country.location} in ${country.file}`);
    await this.store.replace(country.code, days);
    this.cache.delete(country.code);
    return { country: country.code, days: days.length, weeks: toWeeks(days).length };
  }

  async series(code: string): Promise<CovidSeries> {
    const country = this.country(code);
    const cached = this.cache.get(country.code);
    if (cached) return cached;

    const weeks = toWeeks(await this.store.list(country.code));
    if (weeks.length === 0) throw new NotFoundException(`No COVID-19 data has been imported for ${country.code} yet`);
    const series: CovidSeries = {
      country: country.code,
      name: country.name,
      population: country.population,
      source: COVID_SOURCE,
      from: weeks[0].week,
      to: weeks[weeks.length - 1].week,
      totalCases: weeks.reduce((sum, w) => sum + w.cases, 0),
      totalDeaths: weeks.reduce((sum, w) => sum + w.deaths, 0),
      weeks,
    };
    this.cache.set(country.code, series);
    return series;
  }

  /**
   * Fits the growth of weekly cases between `from` and `to` (dates, both included) and turns it
   * into β and R0 for the engine. Pick a window where a wave is still growing.
   * Optional `immune` (0 to 0.95): the share of people already immune when the wave started;
   * the growth then shows Rt and R0 = Rt / (1 − immune).
   */
  async estimate(code: string, query: Record<string, string | undefined>): Promise<CovidEstimate> {
    const from = parseDate(query['from'], 'from');
    const to = parseDate(query['to'], 'to');
    if (from >= to) throw new BadRequestException('"from" must be before "to"');
    const incubationDays = parsePeriod(query['incubationDays'], COVID.incubationDays, 'incubationDays');
    const infectiousDays = parsePeriod(query['infectiousDays'], COVID.infectiousDays, 'infectiousDays');
    const immuneShare = parseShare(query['immune'], 'immune');

    const { country, weeks } = await this.series(code);
    const counts = weeks.filter((w) => w.week >= from && w.week <= to).map((w) => w.cases);
    if (counts.filter((c) => c > 0).length < 3) {
      throw new BadRequestException('Pick a longer window: at least 3 weeks with reported cases are needed');
    }
    const fit = estimateBeta(counts, { incubationDays, infectiousDays }, 7, immuneShare);
    return { country, from, to, incubationDays, infectiousDays, ...fit };
  }

  private country(code: string): CovidCountry {
    const country = COVID_COUNTRIES.find((c) => c.code === code.toUpperCase());
    if (!country) throw new NotFoundException(`No COVID-19 data for "${code}"`);
    return country;
  }
}

function parseDate(value: string | undefined, name: string): string {
  if (!value || !DATE.test(value) || Number.isNaN(Date.parse(value))) {
    throw new BadRequestException(`"${name}" must be a date like 2020-10-04`);
  }
  return value;
}

function parsePeriod(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0.5 || n > 30) throw new BadRequestException(`"${name}" must be between 0.5 and 30 days`);
  return n;
}

function parseShare(value: string | undefined, name: string): number {
  if (value === undefined || value === '') return 0;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > MAX_IMMUNE_SHARE) {
    throw new BadRequestException(`"${name}" must be a share between 0 and ${MAX_IMMUNE_SHARE}`);
  }
  return n;
}

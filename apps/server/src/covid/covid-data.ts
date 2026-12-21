import type { LocalizedText } from '@viralnet/engine';
import type { CovidDay } from './covid.store.js';

/** Countries with real data. The CSV files live in apps/server/data/covid/ (see the README there). */
export interface CovidCountry {
  /** ISO 3166 alpha-3 code, used in the URL: /api/covid/MKD */
  code: string;
  /** The `location` value in Our World in Data's files. */
  location: string;
  name: LocalizedText;
  /** Population used by the simulation (2021 census for Macedonia). */
  population: number;
  /** File name in apps/server/data/covid/. */
  file: string;
}

export const COVID_COUNTRIES: readonly CovidCountry[] = [
  {
    code: 'MKD',
    location: 'North Macedonia', // OWID's name for the country in its CSV: must match exactly
    name: { mk: 'Македонија', en: 'Macedonia' },
    population: 1_836_713,
    file: 'owid-north-macedonia.csv',
  },
];

export const COVID_SOURCE = {
  name: 'Our World in Data (WHO)',
  url: 'https://github.com/owid/covid-19-data/tree/master/public/data/cases_deaths',
  license: 'CC BY 4.0',
} as const;

/** One week of reported numbers; `week` is the Sunday the week ends on (YYYY-MM-DD). */
export interface CovidWeek {
  week: string;
  cases: number;
  deaths: number;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Splits one CSV line; handles fields in double quotes (with commas or "" inside). */
function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      fields.push(field);
      field = '';
    } else field += ch;
  }
  fields.push(field);
  return fields;
}

function toInt(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`Not a number: "${value}"`);
  return Math.round(n);
}

/**
 * Reads Our World in Data's cases/deaths CSV (`full_data.csv` or our one-country copy) and
 * returns the rows of one location. Columns are found by name, so their order does not matter.
 */
export function parseOwidCsv(text: string, location: string, country: string): CovidDay[] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '');
  if (lines.length === 0) throw new Error('The CSV file is empty');
  const header = splitCsvLine(lines[0]).map((h) => h.trim());
  const col = (name: string) => {
    const index = header.indexOf(name);
    if (index < 0) throw new Error(`The CSV file has no "${name}" column`);
    return index;
  };
  const iDate = col('date');
  const iLocation = col('location');
  const iNewCases = col('new_cases');
  const iNewDeaths = col('new_deaths');
  const iTotalCases = col('total_cases');

  const days: CovidDay[] = [];
  let totalCases = 0;
  for (const line of lines.slice(1)) {
    const f = splitCsvLine(line);
    if (f[iLocation] !== location) continue;
    const date = f[iDate];
    if (!DATE.test(date) || Number.isNaN(Date.parse(date))) throw new Error(`Bad date "${date}"`);
    totalCases = toInt(f[iTotalCases]) ?? totalCases;
    days.push({
      country,
      date,
      newCases: toInt(f[iNewCases]) ?? 0,
      totalCases,
      deaths: toInt(f[iNewDeaths]) ?? 0,
    });
  }
  return days.sort((a, b) => a.date.localeCompare(b.date));
}

/** The Sunday that ends the week of `date` (weeks run Monday to Sunday, like WHO's reports). */
export function weekEnding(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7));
  return d.toISOString().slice(0, 10);
}

/** Adds days up into weeks, oldest first. Weeks before the first reported case are left out. */
export function toWeeks(days: readonly CovidDay[]): CovidWeek[] {
  const weeks = new Map<string, CovidWeek>();
  for (const day of days) {
    const key = weekEnding(day.date);
    const week = weeks.get(key) ?? { week: key, cases: 0, deaths: 0 };
    week.cases += day.newCases;
    week.deaths += day.deaths;
    weeks.set(key, week);
  }
  const sorted = [...weeks.values()].sort((a, b) => a.week.localeCompare(b.week));
  const first = sorted.findIndex((w) => w.cases > 0);
  return first < 0 ? [] : sorted.slice(first);
}

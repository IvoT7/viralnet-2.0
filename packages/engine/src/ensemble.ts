import { simulate } from './seir.js';
import { emptySeries } from './seir.js';
import type {
  EnsembleResult,
  Range,
  ScenarioConfig,
  SeriesKey,
  SeriesSet,
  SimulationResult,
  SimulationSummary,
} from './types.js';

const SERIES_KEYS: SeriesKey[] = ['S', 'E', 'I', 'R', 'D', 'V', 'newInfections', 'newDeaths', 'rt'];
const SUMMARY_KEYS: (keyof SimulationSummary)[] = [
  'peakInfected',
  'peakDay',
  'totalInfected',
  'deaths',
  'attackRate',
  'vaccinated',
];

/** Value at quantile q (0..1) of an already sorted array. */
export function quantile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export interface EnsembleOptions {
  runs?: number;
  lowQuantile?: number;
  highQuantile?: number;
}

/**
 * Runs the same scenario many times with different random seeds and returns
 * the median curve plus an uncertainty band (10th-90th percentile by default).
 */
export function runEnsemble(config: ScenarioConfig, options: EnsembleOptions = {}): EnsembleResult {
  const runs = Math.max(1, Math.min(500, Math.round(options.runs ?? 50)));
  const lowQ = options.lowQuantile ?? 0.1;
  const highQ = options.highQuantile ?? 0.9;
  const baseSeed = config.seed ?? 42;

  const results: SimulationResult[] = [];
  for (let k = 0; k < runs; k++) {
    results.push(simulate({ ...config, seed: baseSeed + k * 7919 }));
  }

  const median = emptySeries();
  const low = emptySeries();
  const high = emptySeries();
  const length = config.days + 1;
  const column: number[] = new Array(runs);

  for (const key of SERIES_KEYS) {
    for (let day = 0; day < length; day++) {
      for (let k = 0; k < runs; k++) column[k] = results[k].series[key][day];
      const sorted = [...column].sort((a, b) => a - b);
      median[key].push(quantile(sorted, 0.5));
      low[key].push(quantile(sorted, lowQ));
      high[key].push(quantile(sorted, highQ));
    }
  }

  const summary = {} as Record<keyof SimulationSummary, Range>;
  for (const key of SUMMARY_KEYS) {
    const sorted = results.map((r) => r.summary[key]).sort((a, b) => a - b);
    summary[key] = { low: quantile(sorted, lowQ), median: quantile(sorted, 0.5), high: quantile(sorted, highQ) };
  }

  return { runs, days: config.days, r0: config.disease.r0, median, low, high, summary };
}

/** Turns one series set into CSV text (day per row). */
export function seriesToCsv(series: SeriesSet, keys: SeriesKey[] = SERIES_KEYS): string {
  const rows = [['day', ...keys].join(',')];
  const length = series.S.length;
  for (let day = 0; day < length; day++) {
    rows.push([day, ...keys.map((k) => round(series[k][day]))].join(','));
  }
  return rows.join('\n');
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

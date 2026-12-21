import { TestBed } from '@angular/core/testing';
import { I18n } from '../../core/i18n/i18n';
import { buildReportContent, type ReportInput } from './pdf-report';

const range = (low: number, median: number, high: number) => ({ low, median, high });

const input: ReportInput = {
  title: 'COVID-19, 1,8 мил.',
  diseaseName: 'COVID-19',
  custom: false,
  r0: 2.8,
  incubationDays: 5,
  infectiousDays: 7,
  ifrPct: 0.6,
  population: 1840000,
  initialInfected: 20,
  immunePct: 0,
  days: 365,
  runs: 50,
  seed: 42,
  interventions: [{ type: 'masks', startDay: 10, endDay: 220 }],
  summary: {
    peakInfected: range(200000, 250000, 300000),
    peakDay: range(80, 90, 100),
    totalInfected: range(1400000, 1500000, 1600000),
    attackRate: range(0.8, 0.85, 0.9),
    deaths: range(8000, 9000, 10000),
  } as ReportInput['summary'],
  herdImmunity: 0.643,
  date: new Date(2026, 11, 18),
};

describe('PDF report content', () => {
  let i18n: I18n;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    i18n = TestBed.inject(I18n);
  });

  const build = (r: ReportInput) =>
    buildReportContent(
      r,
      (k, p) => i18n.t(k, p),
      (v, s) => i18n.format(v, s),
    );

  it('writes parameters, measures and results in Macedonian with Macedonian numbers', () => {
    const c = build(input);
    expect(c.subtitle).toContain('18.12.2026');
    expect(c.parameters).toContainEqual(['Популација', '1.840.000']);
    expect(c.measures).toEqual(['Маски: ден 10 – 220']);
    expect(c.results[0]).toEqual(['Врв на заразени', '250.000', '200 илј. – 300 илј.']);
    expect(c.results[2][1]).toBe('85%');
    expect(c.footnote).toContain('50');
  });

  it('switches to English and says when there are no measures', () => {
    i18n.set('en');
    const c = build({ ...input, interventions: [], custom: true });
    expect(c.measures).toEqual(['No measures']);
    expect(c.parameters[0][1]).toContain('COVID-19 (');
    expect(c.results.map((r) => r[0])).toContain('Deaths');
    expect(c.parameters.map((p) => p[0])).not.toContain('Already immune');
  });

  it('lists the people already immune when there are some', () => {
    i18n.set('en');
    const c = build({ ...input, immunePct: 35 });
    expect(c.parameters).toContainEqual(['Already immune', '35.0%']);
  });
});

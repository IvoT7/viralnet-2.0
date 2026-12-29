import { TestBed } from '@angular/core/testing';
import { MUTATION_RULES } from '@viralnet/engine';
import { DICTIONARY } from './dictionary';
import { formatMk, I18n } from './i18n';
import { TranslatePipe } from './pipes';

describe('Macedonian number format', () => {
  it('formats integers, decimals, percentages and compact numbers', () => {
    expect(formatMk(1840000)).toBe('1.840.000');
    expect(formatMk(2.8, 'dec1')).toBe('2,8');
    expect(formatMk(0.941, 'pct')).toBe('94,1%');
    expect(formatMk(313700, 'compact')).toBe('313,7 илј.');
    expect(formatMk(1840000, 'compact')).toBe('1,8 мил.');
    expect(formatMk(950, 'compact')).toBe('950');
  });
});

describe('Dictionary (NFR-03)', () => {
  it('has both languages for every key', () => {
    for (const [key, entry] of Object.entries(DICTIONARY)) {
      expect(entry.mk.trim(), `${key} (mk)`).not.toBe('');
      expect(entry.en.trim(), `${key} (en)`).not.toBe('');
    }
  });

  it('puts the same values in both languages', () => {
    const values = (text: string) => [...new Set(text.match(/\{\w+\}/g))].sort();
    for (const [key, entry] of Object.entries(DICTIONARY)) expect(values(entry.mk), key).toEqual(values(entry.en));
  });

  it('names the day from which the Virus can really mutate', () => {
    const { mk, en } = DICTIONARY['mp.err.refused_too_early'];
    expect([mk, en].map((text) => text.match(/\d+/)![0])).toEqual([String(MUTATION_RULES.firstDay), String(MUTATION_RULES.firstDay)]);
  });
});

describe('I18n service (NFR-03)', () => {
  let i18n: I18n;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    i18n = TestBed.inject(I18n);
  });

  it('defaults to Macedonian and switches to English', () => {
    expect(i18n.t('nav.lab')).toBe('Лабораторија');
    i18n.set('en');
    expect(i18n.t('nav.lab')).toBe('Lab');
  });

  it('fills in parameters', () => {
    i18n.set('en');
    expect(i18n.t('chart.day', { day: 42 })).toBe('Day 42');
  });

  it('returns the key when a translation is missing', () => {
    expect(i18n.t('does.not.exist')).toBe('does.not.exist');
  });

  it('works through the t pipe', () => {
    const pipe = TestBed.runInInjectionContext(() => new TranslatePipe());
    i18n.set('mk');
    expect(pipe.transform('nav.home')).toBe('Почетна');
  });
});

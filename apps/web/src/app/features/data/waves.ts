import type { LocalizedText } from '@viralnet/engine';

/**
 * The big COVID-19 waves in North Macedonia. `from`–`to` is the growing part of each wave
 * (weeks ending on these Sundays), picked by hand from the weekly WHO numbers: from the
 * week cases started to climb steadily to the last week before the peak.
 */
export interface Wave {
  id: string;
  name: LocalizedText;
  from: string;
  to: string;
}

export const WAVES: readonly Wave[] = [
  { id: 'spring2020', name: { mk: 'Пролет 2020', en: 'Spring 2020' }, from: '2020-03-15', to: '2020-04-05' },
  { id: 'summer2020', name: { mk: 'Лето 2020', en: 'Summer 2020' }, from: '2020-05-17', to: '2020-06-14' },
  { id: 'autumn2020', name: { mk: 'Есен 2020', en: 'Autumn 2020' }, from: '2020-09-27', to: '2020-11-08' },
  { id: 'alpha2021', name: { mk: 'Алфа, пролет 2021', en: 'Alpha, spring 2021' }, from: '2021-02-14', to: '2021-03-21' },
  { id: 'delta2021', name: { mk: 'Делта, лето 2021', en: 'Delta, summer 2021' }, from: '2021-07-18', to: '2021-08-15' },
  { id: 'omicron2022', name: { mk: 'Омикрон, зима 2022', en: 'Omicron, winter 2022' }, from: '2021-12-26', to: '2022-01-16' },
  { id: 'summer2022', name: { mk: 'Лето 2022', en: 'Summer 2022' }, from: '2022-06-12', to: '2022-07-24' },
];

export const DEFAULT_WAVE = 'autumn2020';

/** Adds whole days to a YYYY-MM-DD date. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

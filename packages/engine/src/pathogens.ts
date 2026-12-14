import type { Pathogen } from './types.js';

/**
 * Preset diseases. Values are rounded, illustrative figures in the range
 * reported in the literature; they are meant for teaching, not forecasting.
 */
export const PATHOGENS: readonly Pathogen[] = [
  {
    id: 'covid19',
    name: { mk: 'COVID-19', en: 'COVID-19' },
    description: {
      mk: 'Коронавирус SARS-CoV-2, оригинален сој.',
      en: 'SARS-CoV-2 coronavirus, original strain.',
    },
    r0: 2.8,
    incubationDays: 5,
    infectiousDays: 7,
    ifr: 0.006,
  },
  {
    id: 'influenza',
    name: { mk: 'Сезонски грип', en: 'Seasonal flu' },
    description: {
      mk: 'Брзо се шири, ниска смртност.',
      en: 'Spreads fast, low mortality.',
    },
    r0: 1.4,
    incubationDays: 2,
    infectiousDays: 4,
    ifr: 0.001,
  },
  {
    id: 'measles',
    name: { mk: 'Мали сипаници', en: 'Measles' },
    description: {
      mk: 'Една од најзаразните болести што постојат.',
      en: 'One of the most contagious diseases known.',
    },
    r0: 15,
    incubationDays: 10,
    infectiousDays: 8,
    ifr: 0.002,
  },
  {
    id: 'sars',
    name: { mk: 'SARS (2003)', en: 'SARS (2003)' },
    description: {
      mk: 'Помалку заразен, но многу посмртоносен.',
      en: 'Less contagious, far more deadly.',
    },
    r0: 3,
    incubationDays: 5,
    infectiousDays: 10,
    ifr: 0.1,
  },
  {
    id: 'ebola',
    name: { mk: 'Ебола', en: 'Ebola' },
    description: {
      mk: 'Бавно ширење, екстремна смртност.',
      en: 'Slow spread, extreme mortality.',
    },
    r0: 1.8,
    incubationDays: 9,
    infectiousDays: 10,
    ifr: 0.4,
  },
  {
    id: 'alphax',
    name: { mk: 'Alpha-X (измислен)', en: 'Alpha-X (fictional)' },
    description: {
      mk: 'Вирусот од нашиот прв проект во прв семестар.',
      en: 'The virus from our very first project, semester one.',
    },
    r0: 4.5,
    incubationDays: 3,
    infectiousDays: 6,
    ifr: 0.03,
  },
];

export function getPathogen(id: string): Pathogen {
  const found = PATHOGENS.find((p) => p.id === id);
  if (!found) throw new Error(`Unknown pathogen: ${id}`);
  return found;
}

/** Daily transmission rate derived from R0 and the infectious period. */
export function transmissionRate(r0: number, infectiousDays: number): number {
  return r0 / infectiousDays;
}

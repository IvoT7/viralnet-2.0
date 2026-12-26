import type { LocalizedText } from './types.js';

export interface City {
  id: string;
  name: LocalizedText;
  lat: number;
  lng: number;
  /** Resident population of the municipality (2021 census). */
  population: number;
}

/**
 * 20 of the largest urban municipalities of Macedonia; Skopje is the whole City of Skopje.
 * Populations are the total resident population from the 2021 census, State Statistical Office, table T-01:
 * https://www.stat.gov.mk/xls/2022/2.1.22.10-mk-en.xlsx
 */
export const CITIES: readonly City[] = [
  { id: 'skopje', name: { mk: 'Скопје', en: 'Skopje' }, lat: 41.9981, lng: 21.4254, population: 526_502 },
  { id: 'kumanovo', name: { mk: 'Куманово', en: 'Kumanovo' }, lat: 42.1322, lng: 21.7144, population: 98_104 },
  { id: 'bitola', name: { mk: 'Битола', en: 'Bitola' }, lat: 41.0297, lng: 21.3292, population: 85_164 },
  { id: 'tetovo', name: { mk: 'Тетово', en: 'Tetovo' }, lat: 42.0106, lng: 20.9714, population: 84_770 },
  { id: 'prilep', name: { mk: 'Прилеп', en: 'Prilep' }, lat: 41.3451, lng: 21.555, population: 69_025 },
  { id: 'gostivar', name: { mk: 'Гостивар', en: 'Gostivar' }, lat: 41.7972, lng: 20.9083, population: 59_770 },
  { id: 'ohrid', name: { mk: 'Охрид', en: 'Ohrid' }, lat: 41.1231, lng: 20.8016, population: 51_428 },
  { id: 'struga', name: { mk: 'Струга', en: 'Struga' }, lat: 41.1778, lng: 20.6783, population: 50_980 },
  { id: 'strumica', name: { mk: 'Струмица', en: 'Strumica' }, lat: 41.4378, lng: 22.6427, population: 49_995 },
  { id: 'veles', name: { mk: 'Велес', en: 'Veles' }, lat: 41.7156, lng: 21.7756, population: 48_463 },
  { id: 'stip', name: { mk: 'Штип', en: 'Štip' }, lat: 41.7458, lng: 22.1958, population: 44_866 },
  { id: 'kicevo', name: { mk: 'Кичево', en: 'Kičevo' }, lat: 41.5142, lng: 20.9631, population: 39_669 },
  { id: 'kavadarci', name: { mk: 'Кавадарци', en: 'Kavadarci' }, lat: 41.4331, lng: 22.0089, population: 35_733 },
  { id: 'kocani', name: { mk: 'Кочани', en: 'Kočani' }, lat: 41.9164, lng: 22.4128, population: 31_602 },
  { id: 'radovis', name: { mk: 'Радовиш', en: 'Radoviš' }, lat: 41.6383, lng: 22.4644, population: 24_122 },
  { id: 'gevgelija', name: { mk: 'Гевгелија', en: 'Gevgelija' }, lat: 41.1392, lng: 22.5025, population: 21_582 },
  { id: 'kriva-palanka', name: { mk: 'Крива Паланка', en: 'Kriva Palanka' }, lat: 42.2017, lng: 22.3317, population: 18_059 },
  { id: 'negotino', name: { mk: 'Неготино', en: 'Negotino' }, lat: 41.4839, lng: 22.0892, population: 18_194 },
  { id: 'sveti-nikole', name: { mk: 'Свети Николе', en: 'Sveti Nikole' }, lat: 41.865, lng: 21.9425, population: 15_320 },
  { id: 'debar', name: { mk: 'Дебар', en: 'Debar' }, lat: 41.525, lng: 20.5272, population: 15_412 },
];

/** Great-circle distance in kilometres. */
export function distanceKm(a: Pick<City, 'lat' | 'lng'>, b: Pick<City, 'lat' | 'lng'>): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * Gravity model of travel: bigger and closer cities exchange more people.
 * Returns W where W[i][j] is the share of city i's travellers who go to city j
 * (each row sums to 1, diagonal is 0).
 */
export function gravityMatrix(cities: readonly City[]): number[][] {
  return cities.map((from, i) => {
    const weights = cities.map((to, j) => {
      if (i === j) return 0;
      const d = Math.max(10, distanceKm(from, to));
      return to.population / (d * d);
    });
    const total = weights.reduce((sum, w) => sum + w, 0);
    return weights.map((w) => (total > 0 ? w / total : 0));
  });
}

/** The strongest travel links, for drawing arcs on the map. */
export function topConnections(cities: readonly City[], perCity = 3): { from: number; to: number; weight: number }[] {
  const matrix = gravityMatrix(cities);
  const seen = new Set<string>();
  const links: { from: number; to: number; weight: number }[] = [];
  matrix.forEach((row, i) => {
    row
      .map((weight, j) => ({ j, weight: weight * cities[i].population }))
      .sort((a, b) => b.weight - a.weight)
      .slice(0, perCity)
      .forEach(({ j, weight }) => {
        const key = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (!seen.has(key)) {
          seen.add(key);
          links.push({ from: i, to: j, weight });
        }
      });
  });
  return links;
}

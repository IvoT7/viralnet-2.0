import type { InterventionType } from '@viralnet/engine';

/** One colour per SEIR state, used by charts, the map and the UI. */
export const STATE_COLORS = {
  S: '#4c8dff',
  E: '#ffb020',
  I: '#ff3d5a',
  R: '#2fd07f',
  D: '#8b93a1',
  V: '#a78bfa',
} as const;

export type StateKey = keyof typeof STATE_COLORS;

export const UI_COLORS = {
  text: '#e8eef6',
  text2: '#9aa7b8',
  text3: '#5f6c7e',
  grid: '#1b2433',
  panel: '#0d121b',
  accent: '#38e1ff',
  brand: '#ff3d5a',
} as const;

/** Axis, grid and tooltip colours of the charts, per theme (see ColorScheme). */
export interface ChartColors {
  text: string;
  text2: string;
  text3: string;
  grid: string;
  tooltipBg: string;
  tooltipBorder: string;
  pointer: string;
  accent: string;
  /** Background of chart images exported to the PDF report. */
  exportBg: string;
}

export const CHART_COLORS: Record<'dark' | 'light', ChartColors> = {
  dark: {
    text: UI_COLORS.text,
    text2: UI_COLORS.text2,
    text3: UI_COLORS.text3,
    grid: UI_COLORS.grid,
    tooltipBg: 'rgba(12, 17, 26, 0.96)',
    tooltipBorder: '#273345',
    pointer: '#3a4a61',
    accent: UI_COLORS.accent,
    exportBg: '#0a0f17',
  },
  light: {
    text: '#0f1722',
    text2: '#4a5768',
    text3: '#6f7b8c',
    grid: '#e3e8ef',
    tooltipBg: 'rgba(255, 255, 255, 0.97)',
    tooltipBorder: '#c3cddb',
    pointer: '#a9b5c6',
    accent: '#0b7896',
    exportBg: '#ffffff',
  },
};

type Rgba = [number, number, number, number];

/**
 * Colours of the Command Center map (deck.gl), per theme. deck.gl draws with RGBA arrays on a
 * WebGL canvas, so the CSS tokens don't reach it. The city columns keep their prevalence colours
 * (blue → amber → red) in both themes.
 */
export interface MapColors {
  /** Neighbouring countries. */
  land: Rgba;
  landEdge: Rgba;
  /** Macedonia itself (raised a little). */
  country: Rgba;
  countryEdge: Rgba;
  countrySpecular: [number, number, number];
  lakes: Rgba;
  /** Travel routes; the alpha follows how much people travel. */
  routes: [number, number, number];
  routeAlpha: number;
  /** Travellers who don't carry the virus (infected ones are always red). */
  traveller: Rgba;
  /** The selected city's ring and label. */
  selected: Rgba;
  label: Rgba;
  labelOutline: Rgba;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  tooltipInfected: string;
}

export const MAP_COLORS: Record<'dark' | 'light', MapColors> = {
  dark: {
    land: [10, 14, 21, 255],
    landEdge: [38, 50, 68, 255],
    country: [17, 26, 40, 255],
    countryEdge: [56, 225, 255, 200],
    countrySpecular: [40, 60, 80],
    lakes: [14, 44, 66, 255],
    routes: [56, 225, 255],
    routeAlpha: 50,
    traveller: [200, 240, 255, 200],
    selected: [56, 225, 255, 255],
    label: [214, 224, 238, 235],
    labelOutline: [5, 7, 11, 230],
    tooltipBg: 'rgba(12, 17, 26, 0.95)',
    tooltipBorder: '#273345',
    tooltipText: '#e8eef6',
    tooltipInfected: '#ff6b81',
  },
  light: {
    land: [226, 231, 238, 255],
    landEdge: [196, 205, 219, 255],
    // Darker than it looks: the map's lighting brightens the raised country.
    country: [196, 210, 226, 255],
    countryEdge: [11, 120, 150, 220],
    countrySpecular: [60, 70, 80],
    lakes: [191, 227, 242, 255],
    routes: [11, 120, 150],
    routeAlpha: 110,
    traveller: [74, 106, 138, 210],
    selected: [11, 120, 150, 255],
    label: [15, 23, 34, 240],
    labelOutline: [255, 255, 255, 235],
    tooltipBg: 'rgba(255, 255, 255, 0.97)',
    tooltipBorder: '#c3cddb',
    tooltipText: '#0f1722',
    tooltipInfected: '#c8193c',
  },
};

/** Colours for pinned scenarios in the comparison chart. */
export const COMPARE_COLORS = ['#38e1ff', '#a78bfa', '#ffd166'] as const;

export const INTERVENTION_COLORS: Record<InterventionType, string> = {
  masks: '#38e1ff',
  distancing: '#ffd166',
  schools: '#f78c6b',
  lockdown: '#ff3d5a',
  vaccination: '#a78bfa',
};

export function hexToRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.replace('#', ''), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Two series next to each other in one chart. Checked for colour blindness and contrast on both panels. */
export const PAIR_COLORS: Record<'dark' | 'light', readonly [string, string]> = {
  dark: ['#4c8dff', '#c98500'],
  light: ['#2f6fe0', '#c2620a'],
};

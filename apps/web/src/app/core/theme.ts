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

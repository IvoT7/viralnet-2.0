import { computed, DOCUMENT, effect, inject, Injectable, signal } from '@angular/core';
import { type ChartColors, CHART_COLORS } from './theme';

export type Scheme = 'dark' | 'light';

/** Same key as the small script in index.html that applies the theme before Angular starts. */
const STORAGE_KEY = 'viralnet-theme';

function readStored(): Scheme {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

/**
 * Light/dark theme (NFR-03), as signals. Dark is the default look. The chosen theme is kept
 * in localStorage and written to <html data-theme="…">, where the CSS tokens in styles.css
 * switch. Every page follows it; a part that must stay dark uses the `.theme-dark` class (landing hero).
 */
@Injectable({ providedIn: 'root' })
export class ColorScheme {
  private readonly document = inject(DOCUMENT);

  /** What the user picked, and what every page shows. */
  readonly scheme = signal<Scheme>(readStored());
  /** Axis, grid and tooltip colours for the charts in the current theme. */
  readonly chartColors = computed<ChartColors>(() => CHART_COLORS[this.scheme()]);

  constructor() {
    effect(() => {
      const root = this.document.documentElement;
      root.dataset['theme'] = this.scheme();
      this.document.querySelector('meta[name="theme-color"]')?.setAttribute('content', this.scheme() === 'light' ? '#f3f5f9' : '#05070b');
    });
    effect(() => {
      try {
        localStorage.setItem(STORAGE_KEY, this.scheme());
      } catch {
        // Private mode: the choice lasts until the tab closes.
      }
    });
  }

  toggle(): void {
    this.scheme.update((s) => (s === 'dark' ? 'light' : 'dark'));
  }
}

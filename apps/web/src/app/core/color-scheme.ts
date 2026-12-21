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
 * switch. Pages that only have a dark look (the Command Center map) set `forceDark`.
 */
@Injectable({ providedIn: 'root' })
export class ColorScheme {
  private readonly document = inject(DOCUMENT);

  /** What the user picked. */
  readonly scheme = signal<Scheme>(readStored());
  /** True while a dark-only page is open. */
  readonly forceDark = signal(false);
  /** What the page shows right now. */
  readonly effective = computed<Scheme>(() => (this.forceDark() ? 'dark' : this.scheme()));
  /** Axis, grid and tooltip colours for the charts in the current theme. */
  readonly chartColors = computed<ChartColors>(() => CHART_COLORS[this.effective()]);

  constructor() {
    effect(() => {
      const root = this.document.documentElement;
      root.dataset['theme'] = this.effective();
      this.document.querySelector('meta[name="theme-color"]')?.setAttribute('content', this.effective() === 'light' ? '#f3f5f9' : '#05070b');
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

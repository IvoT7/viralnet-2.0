import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import type { LocalizedText } from '@viralnet/engine';
import { DICTIONARY } from './dictionary';

export type Lang = 'mk' | 'en';

const STORAGE_KEY = 'viralnet-lang';

/**
 * Tiny signal-based translation service. Switching the language updates every
 * template that reads it, with no page reload.
 */
@Injectable({ providedIn: 'root' })
export class I18n {
  private readonly document = inject(DOCUMENT);

  readonly lang = signal<Lang>(readStoredLang());
  readonly locale = computed(() => (this.lang() === 'mk' ? 'mk-MK' : 'en-US'));

  constructor() {
    effect(() => {
      const lang = this.lang();
      this.document.documentElement.lang = lang;
      try {
        localStorage.setItem(STORAGE_KEY, lang);
      } catch {
        // storage can be unavailable (private mode); the language still works for this visit
      }
    });
  }

  set(lang: Lang): void {
    this.lang.set(lang);
  }

  t(key: string, params?: Record<string, string | number>): string {
    const entry = DICTIONARY[key];
    if (!entry) return key;
    let text = entry[this.lang()];
    if (params) {
      for (const [name, value] of Object.entries(params)) text = text.replaceAll(`{${name}}`, String(value));
    }
    return text;
  }

  pick(text: LocalizedText): string {
    return text[this.lang()];
  }

  /** Formats numbers for the current language. */
  format(value: number, style: NumberStyle = 'int'): string {
    if (!Number.isFinite(value)) return '–';
    if (this.lang() === 'mk') return formatMk(value, style);
    const locale = this.locale();
    switch (style) {
      case 'compact':
        return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(value);
      case 'pct':
        return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(value);
      case 'dec1':
        return new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(value);
      case 'dec2':
        return new Intl.NumberFormat(locale, { maximumFractionDigits: 2, minimumFractionDigits: 2 }).format(value);
      default:
        return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.round(value));
    }
  }
}

export type NumberStyle = 'int' | 'compact' | 'pct' | 'dec1' | 'dec2';

/**
 * Macedonian number format (1.840.000 · 94,1% · 313,7 илј.), written by hand
 * because some browsers ship without Macedonian locale data.
 */
export function formatMk(value: number, style: NumberStyle = 'int'): string {
  const fixed = (v: number, digits: number, trim: boolean) => {
    const negative = v < 0;
    let [int, frac = ''] = Math.abs(v).toFixed(digits).split('.');
    int = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    if (trim) frac = frac.replace(/0+$/, '');
    return `${negative ? '−' : ''}${int}${frac ? `,${frac}` : ''}`;
  };
  switch (style) {
    case 'compact': {
      const abs = Math.abs(value);
      if (abs >= 1e9) return `${fixed(value / 1e9, 1, true)} млрд.`;
      if (abs >= 1e6) return `${fixed(value / 1e6, 1, true)} мил.`;
      if (abs >= 1e4) return `${fixed(value / 1e3, 1, true)} илј.`;
      return fixed(Math.round(value), 0, false);
    }
    case 'pct':
      return `${fixed(value * 100, 1, true)}%`;
    case 'dec1':
      return fixed(value, 1, false);
    case 'dec2':
      return fixed(value, 2, false);
    default:
      return fixed(Math.round(value), 0, false);
  }
}

function readStoredLang(): Lang {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'mk' || stored === 'en') return stored;
  } catch {
    // ignore
  }
  return 'mk';
}

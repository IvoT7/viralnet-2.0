import { inject, Pipe, type PipeTransform } from '@angular/core';
import type { LocalizedText } from '@viralnet/engine';
import { I18n, type NumberStyle } from './i18n';

/** {{ 'nav.lab' | t }} — translated text. Impure so it follows language changes. */
@Pipe({ name: 't', pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(I18n);

  transform(key: string, params?: Record<string, string | number>): string {
    return this.i18n.t(key, params);
  }
}

/** {{ city.name | loc }} — picks the right language from a { mk, en } object. */
@Pipe({ name: 'loc', pure: false })
export class LocalizedPipe implements PipeTransform {
  private readonly i18n = inject(I18n);

  transform(text: LocalizedText | null | undefined): string {
    return text ? this.i18n.pick(text) : '';
  }
}

/** {{ 1240000 | num:'compact' }} → "1,2 мил." / "1.2M" */
@Pipe({ name: 'num', pure: false })
export class NumberPipe implements PipeTransform {
  private readonly i18n = inject(I18n);

  transform(value: number | null | undefined, style: NumberStyle = 'int'): string {
    return value === null || value === undefined ? '–' : this.i18n.format(value, style);
  }
}

export const I18N_PIPES = [TranslatePipe, LocalizedPipe, NumberPipe] as const;

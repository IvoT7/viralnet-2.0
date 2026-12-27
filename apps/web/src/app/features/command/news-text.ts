import { CITIES, type GameEvent } from '@viralnet/engine';
import type { I18n } from '../../core/i18n/i18n';

/** One game event as a news line, in the current language. Used by every game (solo, versus, audience). */
export function newsText(i18n: I18n, e: GameEvent): string {
  const city = e.cityId ? CITIES.find((c) => c.id === e.cityId) : undefined;
  // An escape variant that found vaccinated people says how many lost their protection.
  const lost = e.type === 'mutation' && e.variant === 'escape' && (e.count ?? 0) > 0;
  const key = e.type !== 'mutation' ? `news.${e.type}` : lost ? 'news.mutation.escapeLost' : `news.mutation.${e.variant}`;
  return i18n.t(key, {
    city: city ? i18n.pick(city.name) : '',
    // Variants are named with Greek letters in the order they appear.
    name: e.value !== undefined ? i18n.t(`variant.name.${e.value}`) : '',
    policy: e.policyId ? i18n.t(`policy.${e.policyId}`) : '',
    value: e.value !== undefined ? i18n.format(e.value) : '',
    count: e.count !== undefined ? i18n.format(e.count) : '',
  });
}

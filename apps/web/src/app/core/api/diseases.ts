import { httpResource } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { type Pathogen, PATHOGENS } from '@viralnet/engine';
import { API_URL } from './api-url';

/** True for the engine's own diseases; the others were added on the admin page. */
export function isBuiltIn(id: string): boolean {
  return PATHOGENS.some((p) => p.id === id);
}

/**
 * The diseases a game can use: the built-in ones at once, and the ones admins added (FR-16) as
 * soon as the server answers. Without a server the list is just the built-in ones.
 * Provided by each page that needs it, so opening the page again asks for the latest list.
 */
@Injectable()
export class Diseases {
  private readonly apiUrl = inject(API_URL);
  private readonly loaded = httpResource<Pathogen[]>(() => (this.apiUrl ? `${this.apiUrl}/pathogens` : undefined));

  readonly all = computed<readonly Pathogen[]>(() => [
    ...PATHOGENS,
    ...(this.loaded.hasValue() ? this.loaded.value().filter((p) => !isBuiltIn(p.id)) : []),
  ]);

  find(id: string): Pathogen | undefined {
    return this.all().find((p) => p.id === id);
  }
}

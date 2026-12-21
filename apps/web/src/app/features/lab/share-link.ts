import type { InterventionType } from '@viralnet/engine';

/** A Lab scenario in the short form used by share links: /lab?s=... */
export interface SharedScenario {
  /** Pathogen preset id. */
  p: string;
  r0: number;
  inc: number;
  inf: number;
  /** IFR in percent. */
  ifr: number;
  pop: number;
  i0: number;
  /** % already immune on day 0; left out when 0 (older links have none). */
  im?: number;
  d: number;
  /** Number of runs. */
  n: number;
  seed: number;
  iv: [InterventionType, number, number][];
}

/** URL-safe Base64 of the JSON, so it fits in a query parameter. */
export function encodeShared(data: SharedScenario): string {
  return btoa(JSON.stringify(data)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The reverse of encodeShared. Throws on a broken link. */
export function decodeShared(encoded: string): SharedScenario {
  return JSON.parse(atob(encoded.replace(/-/g, '+').replace(/_/g, '/'))) as SharedScenario;
}

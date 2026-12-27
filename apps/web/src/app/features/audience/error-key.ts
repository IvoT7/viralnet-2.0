const KNOWN = ['login', 'not_found', 'full', 'not_ready', 'too_many_rooms', 'too_many', 'refused_over'];

/** Dictionary key for a message the server refused. */
export function errorKey(error: string | undefined): string {
  return `aud.err.${error && KNOWN.includes(error) ? error : 'server'}`;
}

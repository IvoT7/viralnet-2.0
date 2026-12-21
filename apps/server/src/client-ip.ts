/** The parts of an Express request that say who sent it. */
export interface RequestLike {
  ip?: string;
  headers?: Record<string, string | string[] | undefined>;
}

/**
 * CLIENT_IP_HEADER names a header that the hosting edge sets to the visitor's IP and that
 * visitors cannot fake. On Render that is Cloudflare's `cf-connecting-ip`. Unset = use req.ip.
 */
export function clientIpHeader(
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const name = env['CLIENT_IP_HEADER']?.trim().toLowerCase();
  return name ? name : null;
}

/**
 * Who sent a request, for the login/register rate limit. X-Forwarded-For is not used on Render:
 * Render and Cloudflare keep whatever the visitor puts in it, so anyone could fake their IP.
 */
export function clientIp(
  req: RequestLike,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const name = clientIpHeader(env);
  if (name) {
    const value = req.headers?.[name];
    const first = (Array.isArray(value) ? value[0] : value)?.trim();
    if (first) return first;
  }
  return req.ip ?? 'unknown';
}

/** For /api/health: whether the configured header arrived (it never shows the IP itself). */
export function clientIpSource(
  req: RequestLike,
  env: NodeJS.ProcessEnv = process.env,
): 'header' | 'connection' {
  const name = clientIpHeader(env);
  const value = name ? req.headers?.[name] : undefined;
  return value && String(value).trim() ? 'header' : 'connection';
}

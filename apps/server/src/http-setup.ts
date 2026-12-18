import type { NestExpressApplication } from '@nestjs/platform-express';

/** Local dev servers (Angular on 4200, tests on any port) may always call the API. */
const LOCAL_ORIGINS: RegExp[] = [
  /^http:\/\/localhost:\d+$/,
  /^http:\/\/127\.0\.0\.1:\d+$/,
];

/**
 * Websites allowed to call the API from the browser (CORS).
 * CORS_ORIGINS is a comma-separated list, e.g.
 *   "https://viralnet-mk.netlify.app,https://*--viralnet-mk.netlify.app"
 * A `*` matches one part of a host name, so the second entry allows Netlify deploy previews.
 */
export function corsOrigins(
  env: NodeJS.ProcessEnv = process.env,
): (string | RegExp)[] {
  const extra = (env['CORS_ORIGINS'] ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0)
    .map((origin) =>
      origin.includes('*') ? wildcardToRegExp(origin) : origin,
    );
  return [...LOCAL_ORIGINS, ...extra];
}

function wildcardToRegExp(origin: string): RegExp {
  const escaped = origin
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '[a-z0-9-]+');
  return new RegExp(`^${escaped}$`);
}

/**
 * How many proxies stand in front of the API (TRUST_PROXY). Hosting services put a load
 * balancer in front, so without this every visitor would share the proxy's IP address
 * and the login rate limit would block everyone at once. Unset or 0 = no proxy (local).
 */
export function trustProxyHops(env: NodeJS.ProcessEnv = process.env): number {
  const hops = Number(env['TRUST_PROXY'] ?? 0);
  return Number.isInteger(hops) && hops > 0 ? hops : 0;
}

/** Global HTTP settings shared by main.ts and the API tests. */
export function configureHttp(
  app: NestExpressApplication,
  env: NodeJS.ProcessEnv = process.env,
): void {
  app.setGlobalPrefix('api');
  app.enableCors({ origin: corsOrigins(env) });
  const hops = trustProxyHops(env);
  if (hops > 0) app.set('trust proxy', hops);
}

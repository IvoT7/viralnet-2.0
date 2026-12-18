import { Logger } from '@nestjs/common';

const DEV_SECRET = 'viralnet-dev-secret-change-me';

/**
 * JWT signing secret from JWT_SECRET. In production it is required; in development and
 * tests a fixed dev secret is used (with a warning), so the API still starts without setup.
 */
export function jwtSecret(env: NodeJS.ProcessEnv = process.env): string {
  const secret = env['JWT_SECRET'];
  if (secret && secret.length >= 16) return secret;
  if (env['NODE_ENV'] === 'production') {
    throw new Error('JWT_SECRET must be set (at least 16 characters) in production.');
  }
  if (env['NODE_ENV'] !== 'test' && env['VITEST'] === undefined) {
    Logger.warn('JWT_SECRET is not set: using a development secret. Never do this in production.', 'Auth');
  }
  return DEV_SECRET;
}

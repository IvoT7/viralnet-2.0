import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

const { DATABASE_URL } = loadEnv('test', process.cwd(), '');
if (!DATABASE_URL) throw new Error('Coverage counts the database tests too. Start PostgreSQL and set DATABASE_URL (npm run db:up).');

const shared = { globals: true, root: './' };

/** All server tests in one run (unit, API in memory, PostgreSQL), so the coverage is the real one. */
export default defineConfig({
  test: {
    projects: [
      { resolve: { tsconfigPaths: true }, test: { ...shared, name: 'unit', include: ['**/*.spec.ts'], env: { DATABASE_URL: '' } } },
      { resolve: { tsconfigPaths: true }, test: { ...shared, name: 'api', include: ['**/*.e2e-spec.ts'], env: { DATABASE_URL: '' } } },
      {
        resolve: { tsconfigPaths: true },
        test: { ...shared, name: 'database', include: ['**/*.db-spec.ts'], env: { DATABASE_URL }, fileParallelism: false },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/generated/**', 'src/main.ts', '**/*spec.ts'],
      reporter: ['text', 'json-summary', 'html'],
      // CI fails when a change brings the coverage below this.
      thresholds: { lines: 97, functions: 97, branches: 90, statements: 95 },
    },
  },
});

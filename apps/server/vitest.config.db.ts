import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

// Database tests: need PostgreSQL and DATABASE_URL (from apps/server/.env or the environment).
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.db-spec.ts'],
    env: loadEnv('test', process.cwd(), ''),
    fileParallelism: false,
  },
});

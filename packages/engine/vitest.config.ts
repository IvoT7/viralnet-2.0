import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/index.ts', 'src/types.ts'],
      reporter: ['text', 'json-summary', 'html'],
      // CI fails when a change brings the coverage below this.
      thresholds: { lines: 97, functions: 97, branches: 90, statements: 95 },
    },
  },
});

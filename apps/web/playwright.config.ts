import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests (Playwright): the real app in Chromium, against the real API.
 *
 *   npx playwright install chromium     (once per computer)
 *   npm run e2e                         (from the repo root: builds the API, then runs the tests)
 *
 * Playwright starts both servers itself and stops them at the end:
 * - the API from its build (`apps/server/dist`), in memory (no database), on port 3001;
 * - the Angular dev server on port 4200 (its `apiUrl` is http://localhost:3001/api).
 * If they are already running (`npm run dev:server`, `npm run dev`), the tests use those instead.
 *
 * `npm run e2e` runs everything in Chromium. `npm run e2e:browsers` runs smoke.e2e.ts in the other
 * browsers (once per computer first: npx playwright install firefox webkit), and with E2E_URL set the
 * same file checks a site that is already online.
 */
const CI = !!process.env['CI'];
/** A site that is already online, for example https://viralnet-mk.onrender.com. Then nothing is started here. */
const LIVE = process.env['E2E_URL'];

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  // Makes the test accounts once (see the file); runs after the servers below have started.
  globalSetup: LIVE ? undefined : './e2e/global-setup.ts',
  fullyParallel: true,
  forbidOnly: CI,
  retries: 0,
  workers: CI ? 2 : undefined,
  timeout: 45_000,
  expect: { timeout: 15_000 },
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: LIVE ?? 'http://localhost:4200',
    viewport: { width: 1280, height: 800 },
    // The landing page reveals sections on scroll; with reduced motion everything is shown at once.
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      // A Chromium that is already installed (for example in Claude's cloud sandbox); empty = Playwright's own.
      use: { launchOptions: { executablePath: process.env['PW_CHROMIUM_PATH'] || undefined } },
    },
    { name: 'firefox', testMatch: 'smoke.e2e.ts', use: { browserName: 'firefox' } },
    { name: 'webkit', testMatch: 'smoke.e2e.ts', use: { browserName: 'webkit' } },
    { name: 'iphone', testMatch: 'smoke.e2e.ts', use: devices['iPhone 15'] },
  ],
  webServer: LIVE ? undefined : [
    {
      command: 'node apps/server/dist/main.js',
      // Repo root: there is no .env there, so the API runs in memory and never touches a database.
      cwd: '../..',
      url: 'http://localhost:3001/api/health',
      // ADMIN_EMAILS: the accessibility test registers this address to open /admin.
      // VERSUS_DAY_MS, AUDIENCE_DAY_MS: whole games in about 45 and 20 seconds. Shorter ones
      // ended before the checks of the running game were done when GitHub's computer was slow.
      env: { PORT: '3001', VERSUS_DAY_MS: '250', AUDIENCE_DAY_MS: '100', DATABASE_URL: '', NODE_ENV: 'test', ADMIN_EMAILS: 'a11y-admin@viralnet.test' },
      reuseExistingServer: !CI,
      timeout: 60_000,
    },
    {
      command: 'npx ng serve --port 4200',
      url: 'http://localhost:4200',
      env: { NG_CLI_ANALYTICS: 'false' },
      reuseExistingServer: !CI,
      timeout: 180_000,
    },
  ],
});

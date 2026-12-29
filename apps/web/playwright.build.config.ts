import base from './playwright.config';

/**
 * The smoke tests on the finished production build, the files Render publishes (`npm run e2e:build` from
 * the repo root). The other tests use the dev server, which doesn't shorten and split the code that way.
 */
const SITE = 'http://localhost:4300';
/** fixtures.ts then sends the calls for the real API to the one on this computer. */
process.env['E2E_BUILD'] = '1';

const [api] = base.webServer as [object, object];

export default {
  ...base,
  testMatch: 'smoke.e2e.ts',
  projects: base.projects!.filter((project) => project.name === 'chromium'),
  use: { ...base.use, baseURL: SITE },
  webServer: [api, { command: 'node e2e/serve-build.mjs', url: SITE, reuseExistingServer: !process.env['CI'] }],
};

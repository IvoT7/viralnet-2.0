import { expect, expectNoSidewaysScroll, type Page, test } from './fixtures';

/** Every page on phones and tablets (NFR-02, NFR-03). */
const SCREENS = {
  'small phone': { width: 360, height: 740 },
  phone: { width: 390, height: 844 },
  'phone on its side': { width: 844, height: 390 },
  tablet: { width: 820, height: 1180 },
  'tablet on its side': { width: 1180, height: 820 },
};
/** What has to be on the page before it is measured, and who has to be logged in. */
const PAGES: { path: string; ready: string; token?: string }[] = [
  { path: '/', ready: 'main h1' },
  { path: '/lab', ready: '.main-chart canvas' },
  { path: '/data', ready: '.kpi-value' },
  { path: '/command', ready: '.modal .btn-primary' },
  { path: '/multiplayer', ready: '.code-input' },
  { path: '/audience', ready: 'main h1' },
  { path: '/leaderboard', ready: 'main h1' },
  { path: '/login', ready: 'main form' },
  { path: '/register', ready: 'main form' },
  { path: '/audience', ready: 'main select', token: 'E2E_HOST_TOKEN' },
  { path: '/multiplayer', ready: 'main select', token: 'E2E_PLAYER_TOKEN' },
  { path: '/profile', ready: 'vn-profile-stats .kpi', token: 'E2E_PLAYER_TOKEN' },
  { path: '/profile/settings', ready: 'main form', token: 'E2E_PLAYER_TOKEN' },
  { path: '/admin', ready: 'vn-admin-regions tbody tr', token: 'E2E_ADMIN_TOKEN' },
];

async function open(page: Page, { path, ready, token }: (typeof PAGES)[number]): Promise<void> {
  await page.evaluate((t) => (t ? localStorage.setItem('viralnet.token', t) : localStorage.removeItem('viralnet.token')), token && process.env[token]!);
  await page.goto(path);
  await expect(page.locator(ready).first()).toBeVisible();
}

test.describe('Pages fit the screen (NFR-02, NFR-03)', () => {
  for (const [screen, viewport] of Object.entries(SCREENS)) {
    // Macedonian has the longer words; English is checked where the room is smallest.
    for (const lang of viewport.width < 400 ? ['mk', 'en'] : ['mk']) {
      test(`${screen}, ${lang}`, async ({ page }) => {
        test.slow();
        await page.setViewportSize(viewport);
        await page.addInitScript((l) => localStorage.setItem('viralnet-lang', l), lang);
        await page.goto('/');
        for (const p of PAGES) {
          await test.step(`${p.path}${p.token ? ' (logged in)' : ''}`, async () => {
            await open(page, p);
            await expectNoSidewaysScroll(page);
          });
        }
      });
    }

    test(`${screen}: the whole game can be used`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/command');
      await page.locator('.modal .btn-primary').click();
      await page.getByRole('button', { name: 'Pause' }).click();
      const masks = page.getByRole('button', { name: /Face masks/ });
      await masks.click();
      await expect(masks).toHaveAttribute('aria-pressed', 'true');
      await page.locator('.top-city').first().click();
      await expect(page.locator('.detail-title')).toBeVisible();
      await expectNoSidewaysScroll(page);
    });
  }
});

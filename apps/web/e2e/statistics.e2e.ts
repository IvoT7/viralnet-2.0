import { expect, expectNoSidewaysScroll, type Page, test } from './fixtures';

/** Statistics on the profile and the charts on the admin page, on a phone. */
test.use({ viewport: { width: 390, height: 844 } });

const logIn = (page: Page, token: string) => page.addInitScript((t) => localStorage.setItem('viralnet.token', t), token);

test('the profile shows how good your games were', async ({ page }) => {
  await logIn(page, process.env['E2E_PLAYER_TOKEN']!);
  await page.goto('/profile');
  const stats = page.locator('vn-profile-stats');
  await expect(stats).toContainText('Average score');
  await expect(stats).toContainText(/average grade [SABCDF]/);
  await expect(stats.getByRole('listitem').filter({ hasText: 'Seasonal flu' })).toContainText(/\d+ · [SABCDF]/);
  await expectNoSidewaysScroll(page);
});

test('the admin page shows the last 30 days as charts and as a table (FR-18)', async ({ page }) => {
  await logIn(page, process.env['E2E_ADMIN_TOKEN']!);
  await page.goto('/admin');
  await expect(page.getByRole('img', { name: 'New users per day, last 30 days' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Games per day, last 30 days' }).locator('canvas')).toBeVisible();
  await page.getByText('The numbers as a table').click();
  const today = page.locator('vn-activity-charts tbody tr').first();
  await expect(today.getByRole('cell').first()).not.toHaveText('0');
  await expectNoSidewaysScroll(page);
});

for (const [path, chart, token] of [
  ['/admin', 'vn-activity-charts', 'E2E_ADMIN_TOKEN'],
  ['/profile', 'vn-profile-stats', 'E2E_PLAYER_TOKEN'],
] as const) {
  test(`${path} is never wider than the screen, not even before a chart is drawn again`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await logIn(page, process.env[token]!);
    // One game is not enough for the chart on the profile.
    await page.route('**/api/leaderboard/mine', async (route) => {
      const response = await route.fetch();
      const [game] = (await response.json()) as { id: string }[];
      await route.fulfill({ response, json: [game, { ...game, id: 'second' }] });
    });
    await page.goto(path);
    await expect(page.locator(`${chart} canvas`).first()).toBeVisible();
    // The resize event comes before the charts get their new size, so this sees the moment in between.
    await page.evaluate(() => {
      const root = document.documentElement;
      addEventListener('resize', () => (root.dataset['overflow'] = String(Math.max(0, root.scrollWidth - innerWidth))), { once: true });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('html')).toHaveAttribute('data-overflow', '0');
  });
}

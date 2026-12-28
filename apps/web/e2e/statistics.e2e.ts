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

test('the admin page shows the last 30 days as charts and as a table', async ({ page }) => {
  await logIn(page, process.env['E2E_ADMIN_TOKEN']!);
  await page.goto('/admin');
  await expect(page.getByRole('img', { name: 'New users per day, last 30 days' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Games per day, last 30 days' }).locator('canvas')).toBeVisible();
  await page.getByText('The numbers as a table').click();
  const today = page.locator('vn-activity-charts tbody tr').first();
  await expect(today.getByRole('cell').first()).not.toHaveText('0');
  await expectNoSidewaysScroll(page);
});

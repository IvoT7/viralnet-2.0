import { expect, expectNoSidewaysScroll, test, waitForLabResult } from './fixtures';

/**
 * The most important things, once per page. They run in every browser (Chromium, Firefox, Safari's
 * WebKit and an iPhone size), and every day against the live site. So they never save anything.
 */
test.describe('Smoke (NFR-06, NFR-07)', () => {
  test('the home page opens the other pages', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Simulate the');
    await page.getByRole('link', { name: 'Open the Lab' }).click();
    await expect(page).toHaveURL(/\/lab$/);
    await expectNoSidewaysScroll(page);
  });

  test('the Lab simulates in a Web Worker and draws the chart', async ({ page }) => {
    await page.goto('/lab');
    await waitForLabResult(page);
    await expect(page.locator('.main-chart canvas').first()).toBeVisible();
    await page.getByRole('button', { name: '+ Lockdown' }).click();
    await expect(page.locator('.measure', { hasText: 'Lockdown' })).toBeVisible();
    await waitForLabResult(page);
  });

  test('a game starts, days pass and a measure can be turned on', async ({ page }) => {
    await page.goto('/command');
    await page.locator('.modal .btn-primary').click();
    await expect(page.locator('.hud-day-value')).toContainText(/^\s*([3-9]|\d\d)/);
    const masks = page.locator('.policy').first();
    await masks.click();
    await expect(masks).toHaveAttribute('aria-pressed', 'true');
  });

  test('the real data comes from the API', async ({ page }) => {
    await page.goto('/data');
    await expect(page.locator('.kpi-value').first()).not.toBeEmpty();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('COVID-19 in Macedonia');
  });

  test('the leaderboard and the login open, and a private page asks for a login', async ({ page }) => {
    await page.goto('/leaderboard');
    await expect(page.locator('main h1')).toBeVisible();
    await page.goto('/profile');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fprofile$/);
    await expect(page.getByLabel('Email')).toBeVisible();
  });
});

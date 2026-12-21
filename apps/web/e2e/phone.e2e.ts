import { expect, expectNoSidewaysScroll, test, waitForLabResult } from './fixtures';

// CLAUDE.md: every page must work at 390 px wide.
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test.describe('Phone width (390 px)', () => {
  for (const lang of ['en', 'mk'] as const) {
    test(`no page scrolls sideways (${lang})`, async ({ page }) => {
      await page.addInitScript((l) => localStorage.setItem('viralnet-lang', l), lang);
      for (const path of ['/', '/lab', '/data', '/login', '/register']) {
        await page.goto(path);
        await expect(page.locator('main h1, main h2').first()).toBeVisible();
        if (path === '/data') await expect(page.locator('.kpi-value').first()).not.toBeEmpty();
        await expectNoSidewaysScroll(page);
      }
    });
  }

  test('the Lab works with touch', async ({ page }) => {
    await page.goto('/lab');
    await waitForLabResult(page);
    await page.getByRole('button', { name: '+ Masks' }).tap();
    await expect(page.locator('.measure', { hasText: 'Masks' })).toBeVisible();
    await waitForLabResult(page);
    await expectNoSidewaysScroll(page);
  });
});

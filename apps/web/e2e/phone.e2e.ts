import { expect, expectNoSidewaysScroll, test, waitForLabResult } from './fixtures';

// Touch on a phone. That every page fits the screen is checked in layout.e2e.ts.
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test.describe('Touch on a phone (NFR-02)', () => {
  test('the Lab works with touch', async ({ page }) => {
    await page.goto('/lab');
    await waitForLabResult(page);
    await page.getByRole('button', { name: '+ Masks' }).tap();
    await expect(page.locator('.measure', { hasText: 'Masks' })).toBeVisible();
    await waitForLabResult(page);
    await expectNoSidewaysScroll(page);
  });
});

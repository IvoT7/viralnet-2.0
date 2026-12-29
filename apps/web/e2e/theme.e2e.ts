import { expect, test } from './fixtures';

test.describe('Light and dark theme (NFR-03)', () => {
  test('starts dark, switches to light, and remembers it', async ({ page }) => {
    await page.goto('/lab');
    const html = page.locator('html');
    const toggle = page.getByRole('button', { name: 'Light theme' });
    await expect(html).not.toHaveAttribute('data-theme', 'light');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');

    await toggle.click();
    await expect(html).toHaveAttribute('data-theme', 'light');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(background).not.toBe('rgb(5, 7, 10)');

    await page.reload();
    await expect(html).toHaveAttribute('data-theme', 'light');
  });

  test('the Command Center follows the theme and has the switch too', async ({ page }) => {
    await page.goto('/lab');
    await page.getByRole('button', { name: 'Light theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await page.getByRole('navigation').getByRole('link', { name: 'Command Center' }).click();
    await expect(page).toHaveURL(/\/command$/);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    const background = await page.locator('.cc').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(background).toBe('rgb(243, 245, 249)');

    const toggle = page.getByRole('button', { name: 'Light theme' });
    await toggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    // A fresh visit straight to /command starts in the saved theme, with no dark flash first.
    // The choice is saved a moment after the click, so wait for it before reloading.
    await toggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('viralnet-theme'))).toBe('light');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });
});

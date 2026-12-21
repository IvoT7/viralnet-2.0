import { expect, test } from './fixtures';

test.describe('Light and dark theme', () => {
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

  test('the Command Center map stays dark and hides the switch', async ({ page }) => {
    await page.goto('/lab');
    await page.getByRole('button', { name: 'Light theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await page.getByRole('navigation').getByRole('link', { name: 'Command Center' }).click();
    await expect(page).toHaveURL(/\/command$/);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('button', { name: 'Light theme' })).toHaveCount(0);

    await page.getByRole('navigation').getByRole('link', { name: 'Lab' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });
});

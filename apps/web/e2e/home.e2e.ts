import { expect, test } from './fixtures';

test.describe('Home page', () => {
  test('shows the hero and the four modes, and its links open the pages', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('Simulate the next pandemic · ViralNet');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Simulate the');

    const modes = page.locator('#modes');
    for (const name of ['Command Center', 'Simulation Lab', 'Virus vs Ministry', 'Real data']) {
      await expect(modes.getByRole('heading', { name, level: 3 })).toBeVisible();
    }

    await page.getByRole('link', { name: 'Open the Lab' }).click();
    await expect(page).toHaveURL(/\/lab$/);
    await expect(page).toHaveTitle('Simulation Lab · ViralNet');

    await page.getByRole('navigation').getByRole('link', { name: 'Real data' }).click();
    await expect(page).toHaveURL(/\/data$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('COVID-19 in Macedonia');
  });

  test('switches between Macedonian and English and remembers the choice', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'МК' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'mk');
    await expect(page).toHaveTitle('Симулирај ја следната пандемија · ViralNet');
    await expect(
      page.getByRole('navigation').getByRole('link', { name: 'Лабораторија' }),
    ).toBeVisible();

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'mk');

    await page.getByRole('button', { name: 'EN' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Lab' })).toBeVisible();
  });
});

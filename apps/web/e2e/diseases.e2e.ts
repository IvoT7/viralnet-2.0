import { checkBothThemes } from './axe';
import { expect, expectNoSidewaysScroll, test } from './fixtures';

/** A disease made on the admin page can be played in every game (FR-16), but not for the leaderboard. */
test('an admin adds a disease and the games offer it', async ({ page }, testInfo) => {
  test.slow();
  // A second try must not meet the disease of the first one.
  const name = `Zombie flu ${testInfo.retry}`;
  const token = process.env['E2E_ADMIN_TOKEN']!;
  await page.addInitScript((t) => localStorage.setItem('viralnet.token', t), token);
  await page.goto('/admin');
  const section = page.locator('vn-admin-pathogens');
  await section.getByLabel('Name').fill(name);
  await section.getByLabel(/^β/).fill('0.6');
  await section.getByLabel(/^Infectious period/).fill('5');
  await expect(section.getByText('R₀ = β × infectious period = 3.0')).toBeVisible();
  await section.getByRole('button', { name: 'Save' }).click();
  await expect(section.getByRole('cell', { name, exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoSidewaysScroll(page);
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.goto('/command');
  await page.getByRole('button', { name }).click();
  const note = page.getByText('An admin added this disease');
  await expect(note).toBeVisible();
  await checkBothThemes(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoSidewaysScroll(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: /COVID-19/ }).click();
  await expect(note).toBeHidden();
  await page.getByRole('button', { name }).click();
  await page.getByRole('button', { name: /Start/ }).click();
  await expect(page.locator('.hud-day-value')).toBeVisible();

  await page.goto('/audience');
  await expect(page.getByRole('option', { name })).toBeAttached();

  await page.goto('/multiplayer');
  await expect(page.getByRole('option', { name })).toBeAttached();
  await page.locator('select').first().selectOption({ label: name });
  await page.getByRole('button', { name: 'Create a room' }).click();
  await expect(page.getByText(`Disease: ${name}`)).toBeVisible();

  page.on('dialog', (d) => void d.accept());
  await page.goto('/admin');
  await section.getByRole('button', { name: new RegExp(`^Delete ?: ${name}`) }).click();
  await expect(section.getByRole('cell', { name, exact: true })).toBeHidden();
});

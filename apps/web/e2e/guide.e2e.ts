import { expectNoAxeProblems } from './axe';
import { expect, expectNoSidewaysScroll, type Page, test } from './fixtures';

/** The guide of the first game. Other tests start with it already seen (fixtures.ts). */
test.use({
  storageState: {
    cookies: [],
    origins: [{ origin: 'http://localhost:4200', localStorage: [{ name: 'viralnet.guide', value: 'new' }] }],
  },
});

const day = async (page: Page) => parseInt(await page.locator('.hud-day-value').innerText(), 10);

test('the first game starts with a guide and waits until it is closed', async ({ page }) => {
  test.slow();
  await page.goto('/command');
  await page.getByRole('button', { name: /Start/ }).click();
  await expect(page.getByRole('dialog', { name: 'You are the Ministry of Health' })).toBeFocused();
  await expectNoAxeProblems(page);

  // With the keyboard: Tab goes to Skip, then to Next. Space presses the button, not the game's pause.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await expect(page.getByRole('dialog', { name: 'Choose measures' })).toBeVisible();
  await expect(page.locator('.policies')).toHaveClass(/guided/);
  // The measures work while the guide talks about them.
  await page.getByRole('button', { name: /Face masks/ }).click();
  await expect(page.getByRole('button', { name: /Face masks/ })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('dialog', { name: 'Choose measures' })).toBeVisible();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Step 5 of 5')).toBeVisible();
  expect(await day(page)).toBe(0);

  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => day(page)).toBeGreaterThan(0);

  // Not again after a refresh, only when you ask for it. Then the game waits too.
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect.poll(() => day(page)).toBeGreaterThan(1);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'How to play' }).click();
  const stopped = await day(page);
  await page.waitForTimeout(1_500);
  expect(await day(page)).toBe(stopped);
  await page.keyboard.press('Escape');
  await expect.poll(() => day(page)).toBeGreaterThan(stopped);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('the guide scrolls to the part it explains', async ({ page }) => {
    test.slow();
    await page.goto('/command');
    await page.getByRole('button', { name: /Start/ }).tap();
    await expectNoSidewaysScroll(page);
    for (const part of ['.policies', '.hud-meters', 'vn-map-view', '.hud-speed']) {
      await page.getByRole('button', { name: 'Next' }).tap();
      await expect(page.locator(part)).toHaveClass(/guided/);
      await expect(page.locator(part)).toBeInViewport();
    }
    await expectNoSidewaysScroll(page);
    await expectNoAxeProblems(page);
    await page.getByRole('button', { name: 'Play', exact: true }).tap();
    await expect.poll(() => day(page)).toBeGreaterThan(0);
  });
});

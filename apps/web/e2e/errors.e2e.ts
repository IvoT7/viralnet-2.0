import { expect, test, waitForLabResult } from './fixtures';

/** For example Firefox on a computer without a graphics card, like the ones GitHub runs the tests on. */
test('without WebGL there is a message instead of the map, and the game still works', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.startsWith('webgl') ? null : Reflect.apply(original, this, [type, ...rest]);
    } as typeof original;
  });
  await page.goto('/command');
  await page.locator('.modal .btn-primary').click();
  await expect(page.locator('.map-failed')).toContainText('no WebGL2');
  await expect(page.locator('.hud-day-value')).toContainText(/^\s*([2-9]|\d\d)/);
  await page.locator('.top-city').first().click();
  await expect(page.locator('.detail-title')).toHaveText('Skopje');
});

/** What people see when the server is asleep, broken or gone. The pages must stay usable. */
test.describe('When the server does not answer', () => {
  test.use({ allowedConsole: [/Failed to load resource/] });

  test.beforeEach(async ({ page }) => {
    await page.route('**/api/**', (route) => route.abort('connectionrefused'));
  });

  test('the Lab still simulates', async ({ page }) => {
    await page.goto('/lab');
    await waitForLabResult(page);
  });

  test('a whole start of a game still works', async ({ page }) => {
    await page.goto('/command');
    await page.locator('.modal .btn-primary').click();
    await expect(page.locator('.hud-day-value')).toContainText(/^\s*([2-9]|\d\d)/);
  });

  test('login explains the problem and lets you try again', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('ana@viralnet.test');
    await page.getByLabel('Password').fill('password123');
    const submit = page.locator('form button[type="submit"]');
    await submit.click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(submit).toBeEnabled();
  });

  for (const path of ['/data', '/leaderboard']) {
    test(`${path} says so instead of loading forever`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('main h1')).toBeVisible();
      await expect(page.locator('main')).toContainText(/server|try again/i);
    });
  }
});

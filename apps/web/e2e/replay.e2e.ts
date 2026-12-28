import { expect, expectNoSidewaysScroll, test } from './fixtures';

/** Watching a leaderboard game, and continuing your own game after a refresh. */
test('watch a leaderboard game on a phone, then play yourself', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/leaderboard');
  await expectNoSidewaysScroll(page);
  await page.getByRole('link', { name: 'Watch : Host' }).click();
  await expect(page).toHaveURL(/\/command\?replay=/);

  const replay = page.getByRole('region', { name: 'Game replay' });
  await expect(replay).toContainText('Host');
  await page.getByRole('button', { name: 'Pause' }).click();
  const masks = page.getByRole('button', { name: /Face masks/ });
  await expect(masks).toHaveAttribute('aria-pressed', 'true');
  // A click on a measure changes nothing: it is somebody else's game.
  await masks.click({ force: true });
  await expect(masks).toHaveAttribute('aria-pressed', 'true');
  await expectNoSidewaysScroll(page);

  const day = replay.getByRole('slider', { name: 'Day' });
  await day.fill('60');
  await expect(page.locator('.hud-day-value')).toContainText('60');
  await day.press('ArrowLeft');
  await expect(page.locator('.hud-day-value')).toContainText('59');
  await day.press('End');
  const report = page.getByRole('dialog');
  await expect(report).toContainText('Host');
  await expect(report.getByRole('button', { name: /Submit/ })).toHaveCount(0);

  await report.getByRole('link', { name: 'Play yourself' }).click();
  await expect(page).toHaveURL(/\/command$/);
  await expect(page.getByRole('button', { name: /Start/ })).toBeVisible();
});

test('a game goes on after a refresh', async ({ page }) => {
  test.slow();
  await page.goto('/command');
  await expect(page.getByRole('region', { name: /Your last game/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Start/ }).click();
  await page.getByRole('button', { name: /Face masks/ }).click();
  const shown = page.locator('.hud-day-value');
  await expect.poll(async () => parseInt(await shown.innerText(), 10)).toBeGreaterThanOrEqual(3);
  await page.getByRole('button', { name: 'Pause' }).click();
  const day = parseInt(await shown.innerText(), 10);

  await page.reload();
  const last = page.getByRole('region', { name: /Your last game/ });
  await expect(last).toContainText(`Day ${day}`);
  await last.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('button', { name: /Face masks/ })).toHaveAttribute('aria-pressed', 'true');
  expect(parseInt(await shown.innerText(), 10)).toBeGreaterThanOrEqual(day);
});

test.describe('a game that is not there', () => {
  test.use({ allowedConsole: [/404/] });
  test('says so and leads back to the leaderboard', async ({ page }) => {
    await page.goto('/command?replay=nothing');
    await expect(page.getByText('There is no such game.')).toBeVisible();
    await page.getByRole('link', { name: 'To the leaderboard' }).click();
    await expect(page).toHaveURL(/\/leaderboard$/);
  });
});

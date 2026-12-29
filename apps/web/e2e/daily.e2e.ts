import { expect, expectNoSidewaysScroll, test } from './fixtures';

/** The daily challenge from start to finish. Days last 10 ms at 4×, so the game takes a few seconds. */
test('play the daily challenge, submit it and find it on the list of the day (FR-10)', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((token) => {
    localStorage.setItem('viralnet.token', token);
    const realSetTimeout = window.setTimeout;
    const DAY_AT_4X = 140;
    window.setTimeout = ((run: TimerHandler, ms?: number, ...args: unknown[]) =>
      realSetTimeout(run, ms === DAY_AT_4X ? 10 : ms, ...args)) as typeof window.setTimeout;
  }, process.env['E2E_PLAYER_TOKEN']!);

  await page.goto('/command');
  const daily = page.getByRole('region', { name: /Daily challenge/ });
  const game = await daily.locator('b').innerText();
  // Nothing sticks out of the box (the page check can't see inside the dialog).
  expect(await daily.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await expectNoSidewaysScroll(page);
  await daily.getByRole('button', { name: 'Play the challenge' }).click();
  await page.getByRole('button', { name: '4×' }).click();

  await page.getByRole('button', { name: /Submit to leaderboard/ }).click({ timeout: 60_000 });
  await expect(page.getByText('You are #1 in the daily challenge')).toBeVisible();
  await page.getByRole('link', { name: 'See the list' }).click();

  await expect(page).toHaveURL(/\/leaderboard\?daily=\d{4}-\d{2}-\d{2}$/);
  await expect(page.getByRole('button', { name: 'Today' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.challenge')).toContainText(game);
  await expect(page.getByRole('table').getByText('you')).toBeVisible();
  await expectNoSidewaysScroll(page);
});

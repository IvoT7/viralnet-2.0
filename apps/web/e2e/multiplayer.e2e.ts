import type { WebSocketRoute } from '@playwright/test';
import { checkBothThemes, expectNoAxeProblems } from './axe';
import { expect, expectNoSidewaysScroll, test, type Page } from './fixtures';

/** Virus vs Ministry with two real pages. A day lasts 250 ms here (VERSUS_DAY_MS). */
async function openAs(page: Page, token: string, address: string): Promise<void> {
  await page.addInitScript((t) => {
    localStorage.setItem('viralnet.token', t);
    localStorage.setItem('viralnet-lang', 'en');
  }, token);
  await page.goto(address);
}

test('two players play a whole game, the Virus with only a keyboard (FR-11, FR-12, NFR-04)', async ({ page: ministry, browser }) => {
  test.slow();
  await openAs(ministry, process.env['E2E_HOST_TOKEN']!, '/multiplayer');
  await ministry.getByRole('button', { name: 'Create a room' }).click();
  const code = (await ministry.locator('.room-code').innerText()).trim();

  // The Virus plays on a phone.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const virus = await context.newPage();
  await openAs(virus, process.env['E2E_ADMIN_TOKEN']!, `/multiplayer?code=${code}`);
  await virus.getByRole('button', { name: 'Play', exact: true }).click();
  await ministry.getByRole('button', { name: /Start/ }).click();

  // No map needed: choose the city in the list and press Enter on the outbreak.
  const target = virus.getByLabel('Target city');
  await target.focus();
  // One letter is enough. With the whole word, a slow browser forgets the first letters and "r" picks Radovish.
  await virus.keyboard.press('o');
  await expect(target).toHaveValue('ohrid');
  const outbreak = virus.getByRole('button', { name: /Outbreak/ });
  await expect(outbreak).toBeEnabled();
  await virus.keyboard.press('Tab');
  await expect(outbreak).toBeFocused();
  await virus.keyboard.press('Enter');
  await expect(ministry.locator('.history')).toContainText('outbreak in Ohrid');
  await expect(target).toHaveValue('');

  await ministry.getByRole('button', { name: /Face masks/ }).click();
  await expect(virus.locator('.history')).toContainText('Face masks on');
  await Promise.all([checkBothThemes(ministry), checkBothThemes(virus)]);
  await expectNoSidewaysScroll(virus);
  // Still running, so the checks above really saw a live game.
  await expect(ministry.locator('.result')).toHaveCount(0);

  await virus.locator('.history').scrollIntoViewIfNeeded();
  await expect(virus.getByRole('heading', { name: /wins/ })).toBeInViewport({ timeout: 70_000 });
  await expect(ministry.getByRole('heading', { name: /wins/ })).toBeInViewport();
  await checkBothThemes(ministry);
  await expectNoAxeProblems(virus);

  // The game is on both profiles (newest first), once as a win and once as a loss.
  await ministry.goto('/profile');
  await virus.goto('/profile');
  const lines = await Promise.all([
    ministry.getByText(/^(Won|Lost) against Admin/).first().innerText(),
    virus.getByText(/^(Won|Lost) against Host/).first().innerText(),
  ]);
  expect(lines.map((l) => l.split(' ')[0]).sort()).toEqual(['Lost', 'Won']);
  await checkBothThemes(ministry);
  await expectNoSidewaysScroll(virus);
  await context.close();
});

test('a guest plays against the computer on a phone, without logging in', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/multiplayer');
  await expect(page.getByRole('button', { name: 'Play against the computer' })).toBeVisible();
  await checkBothThemes(page);
  await expectNoSidewaysScroll(page);
  await page.getByRole('button', { name: 'Virus', exact: true }).click();
  await page.getByRole('button', { name: 'Play against the computer' }).click();
  await expect(page.getByRole('heading', { name: 'Ministry · Computer' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Virus · Guest' })).toBeVisible();
  await page.getByLabel('Target city').selectOption({ label: 'Ohrid' });
  await page.getByRole('button', { name: /Outbreak/ }).click();
  await expect(page.locator('.history')).toContainText('Guest: outbreak in Ohrid');
  await expect(page.locator('.history')).toContainText('Computer: Face masks on');
  await expectNoSidewaysScroll(page);
  await expect(page.getByRole('heading', { name: /wins/ })).toBeInViewport({ timeout: 70_000 });
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.getByRole('button', { name: 'Play against the computer' })).toBeVisible();
});

test('a lost connection: a player with an account gets the game back, a guest hears that it is over', async ({ page, browser }) => {
  test.slow();
  const play = async (who: Page) => {
    let connection: WebSocketRoute | undefined;
    await who.routeWebSocket(/socket\.io/, (ws) => {
      connection = ws;
      ws.connectToServer();
    });
    return () => connection!.close();
  };
  const day = async (who: Page) => parseInt(await who.locator('.hud b').first().innerText(), 10);

  const cutPlayer = await play(page);
  await openAs(page, process.env['E2E_PLAYER_TOKEN']!, '/multiplayer');
  await page.getByRole('button', { name: 'Computer', exact: true }).click();
  await page.getByRole('button', { name: 'Play against the computer' }).click();
  await expect.poll(() => day(page)).toBeGreaterThan(2);
  await cutPlayer();
  const before = await day(page);
  await expect.poll(() => day(page), { timeout: 20_000 }).toBeGreaterThan(before + 10);
  await page.getByRole('button', { name: /Testing/ }).click();
  await expect(page.locator('.history')).toContainText('Axe: Testing');

  const guest = await (await browser.newContext()).newPage();
  const cutGuest = await play(guest);
  await guest.addInitScript(() => localStorage.setItem('viralnet-lang', 'en'));
  await guest.goto('/multiplayer');
  await guest.getByRole('button', { name: 'Play against the computer' }).click();
  await expect.poll(() => day(guest)).toBeGreaterThan(2);
  await cutGuest();
  await expect(guest.getByText('The connection was lost and the game can not go on.')).toBeVisible({ timeout: 20_000 });
  await expect(guest.getByRole('button', { name: 'Play against the computer' })).toBeVisible();
  await guest.context().close();
});

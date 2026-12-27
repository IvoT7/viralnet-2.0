import { expectNoAxeProblems } from './axe';
import type { WebSocketRoute } from '@playwright/test';
import { expect, expectNoSidewaysScroll, test, type Page } from './fixtures';

/**
 * Audience mode with real pages: a big screen and phones, each in its own browser context (so each
 * phone has its own storage, like in a real room). A day lasts 50 ms here (AUDIENCE_DAY_MS).
 * One after another, because a host has one room at a time.
 */
test.describe.configure({ mode: 'serial' });

/** The big screen, logged in, showing the QR code. Returns the address in the code. */
async function openRoom(page: Page): Promise<string> {
  await page.addInitScript((t) => localStorage.setItem('viralnet.token', t), process.env['E2E_HOST_TOKEN']!);
  await page.goto('/audience');
  await page.getByRole('button', { name: 'Show the QR code' }).click();
  const link = page.locator('.link');
  await expect(link).toHaveText(/\/audience\/[A-Z]{5}$/);
  return (await link.innerText()).trim();
}

async function checkBothThemes(page: Page): Promise<void> {
  await expectNoAxeProblems(page);
  await page.getByRole('button', { name: 'Light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expectNoAxeProblems(page);
  await page.getByRole('button', { name: 'Light theme' }).click();
}

test('a whole room plays: scan, vote, count and result', async ({ page, browser }) => {
  test.slow();
  const link = await openRoom(page);
  await expect(page.getByRole('img', { name: /QR code/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Start/ })).toBeDisabled();
  await checkBothThemes(page);

  const phoneContext = () => browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  /** The live connection of each phone, so the test can cut it. */
  const connections = new Map<string, WebSocketRoute>();
  const openPhone = async (city: string) => {
    const phone = await (await phoneContext()).newPage();
    await phone.addInitScript(() => localStorage.setItem('viralnet-lang', 'en'));
    await phone.routeWebSocket(/socket\.io/, (ws) => {
      connections.set(city, ws);
      ws.connectToServer();
    });
    await phone.goto(link);
    await phone.getByLabel('Your city').selectOption({ label: city });
    await phone.getByRole('button', { name: 'Join' }).click();
    await expect(phone.getByRole('heading', { level: 1 })).toBeVisible();
    return phone;
  };
  const ohrid = await openPhone('Ohrid (51,428)');
  const bitola = await openPhone('Bitola (85,164)');
  await expect(page.getByText('Mayors: 2')).toBeVisible();

  // Both want masks, only one wants a lockdown.
  await ohrid.getByRole('button', { name: /Face masks/ }).click();
  await ohrid.getByRole('button', { name: /Lockdown/ }).click();
  await bitola.getByRole('button', { name: /Face masks/ }).click();
  await expect(bitola.getByText('Your vote is saved')).toBeVisible();
  await checkBothThemes(bitola);
  await expectNoSidewaysScroll(bitola);

  // The phone locks its screen and loses the connection: it comes back by itself, with its votes.
  await connections.get('Bitola (85,164)')!.close();
  await expect(page.getByText('Mayors: 1')).toBeVisible();
  await expect(page.getByText('Mayors: 2')).toBeVisible();

  await page.getByRole('button', { name: /Start/ }).click();
  await expect(page.getByText('2 of 2 have voted')).toBeVisible();
  const row = (name: string) => page.locator('.row').filter({ hasText: name });
  await expect(row('Face masks')).toContainText('100%');
  await expect(row('Face masks').locator('.badge')).toHaveText('on');
  await expect(row('Lockdown')).toContainText('50%');
  await expect(row('Lockdown').locator('.badge')).toHaveCount(0);
  await expect(ohrid.getByText(/Next count in/)).toBeVisible();

  // The phone is reloaded in the middle of the game: same city, same votes, no questions.
  await ohrid.reload();
  await expect(ohrid.getByRole('heading', { level: 1, name: 'Ohrid' })).toBeVisible();
  await ohrid.getByRole('button', { name: /Public campaign/ }).scrollIntoViewIfNeeded();

  await expect(page.getByRole('heading', { name: /Together you got a grade/ })).toBeVisible({ timeout: 40_000 });
  // The phone was scrolled down to the last measure; it must still show the result.
  await expect(ohrid.getByRole('heading', { name: /Your city came number \d+ of 20/ })).toBeInViewport();
  await checkBothThemes(page);
  await checkBothThemes(ohrid);

  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.getByRole('button', { name: 'Show the QR code' })).toBeVisible();
  await expect(ohrid.getByText('The game was closed.')).toBeVisible();
  await ohrid.context().close();
  await bitola.context().close();
});

test('the big screen keeps its room after a reload, also on a small screen', async ({ page }) => {
  const link = await openRoom(page);
  await page.reload();
  await expect(page.locator('.link')).toHaveText(link);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoSidewaysScroll(page);
  await expectNoAxeProblems(page);
  await page.getByRole('button', { name: 'Close the game' }).click();
  await expect(page.getByRole('button', { name: 'Show the QR code' })).toBeVisible();
});

test('a wrong code says so, and the code can be typed in', async ({ page }) => {
  await page.goto('/audience');
  await expect(page.getByText('Log in to open a game')).toBeVisible();
  await page.getByRole('textbox', { name: 'Code' }).fill('zzzzz');
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page).toHaveURL(/\/audience\/ZZZZZ$/);
  await expect(page.getByRole('alert')).toHaveText('There is no game with that code.');
});

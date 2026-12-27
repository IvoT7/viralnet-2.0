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

test('two players play a whole game, the Virus with only a keyboard', async ({ page: ministry, browser }) => {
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

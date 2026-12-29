import { expectNoAxeProblems } from './axe';
import { expect, test, waitForLabResult, type Page } from './fixtures';

/**
 * Accessibility (NFR: keyboard + WCAG 2.2 AA).
 *
 * 1. axe-core checks every page in both themes, on a computer and on a phone. axe finds about half of
 *    all WCAG problems by itself (contrast, names of buttons/links/fields, ARIA, headings, landmarks).
 * 2. Keyboard tests cover what axe cannot see: the skip link, the disease choice, sliders, measures.
 *
 * Pages: home, Lab, real data, login, register, leaderboard, profile, account settings, admin, the multiplayer lobby and
 * waiting room, audience mode (the form; the rest is in audience.e2e.ts), and the Command Center: start screen, in game (whole country and one city), watching a game, and end report.
 */
/** Accounts made once by e2e/global-setup.ts: a player with one game, and an admin. */
const playerToken = () => process.env['E2E_PLAYER_TOKEN']!;
const adminToken = () => process.env['E2E_ADMIN_TOKEN']!;

/**
 * Starts a Command Center game with a few measures on and lets it run at 4×.
 * The game is the same every time (fixed seed, measures chosen while paused on the first days)
 * and its days last a few milliseconds, so a whole game takes seconds.
 */
async function playCommandGame(page: Page): Promise<void> {
  // The 3D map keeps drawing, so axe needs more time when many tests run at once.
  test.slow();
  await page.addInitScript(() => {
    Math.random = () => 0.42;
    const realSetTimeout = window.setTimeout;
    const DAY_AT_4X = 140;
    window.setTimeout = ((run: TimerHandler, ms?: number, ...args: unknown[]) =>
      realSetTimeout(run, ms === DAY_AT_4X ? 10 : ms, ...args)) as typeof window.setTimeout;
  });
  await page.goto('/command');
  await page.getByRole('button', { name: /Start/ }).click();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: /Face masks/ }).click();
  await page.getByRole('button', { name: /Testing/ }).click();
  await page.getByRole('button', { name: '4×' }).click();
}

/** Lets the game run until the given day, then pauses it. */
async function pauseOnDay(page: Page, day: number): Promise<void> {
  await expect
    .poll(async () => parseInt(await page.locator('.hud-day-value').innerText(), 10), { timeout: 60_000, intervals: [50] })
    .toBeGreaterThanOrEqual(day);
  await page.getByRole('button', { name: 'Pause' }).click();
}

/** Each page in the state where it shows the most (results, open panels, error messages). */
const PAGES: { name: string; open: (page: Page) => Promise<void> }[] = [
  {
    name: 'home',
    open: async (page) => {
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    },
  },
  {
    name: 'Lab with a measure, a comparison and a saved scenario',
    open: async (page) => {
      await page.goto('/lab');
      await waitForLabResult(page);
      await page.getByRole('button', { name: '+ Lockdown' }).click();
      await waitForLabResult(page);
      await page.getByRole('button', { name: 'Pin to compare' }).click();
      await page.getByRole('tab', { name: /Compare/ }).click();
      await page.getByLabel('Scenario name').fill('Accessibility check');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(page.getByRole('status').filter({ hasText: 'The server ran it' })).toBeVisible();
    },
  },
  {
    name: 'real data with the method open',
    open: async (page) => {
      await page.goto('/data');
      await expect(page.getByText(/With no change in behaviour/)).toBeVisible();
      await page.locator('details.method summary').click();
    },
  },
  {
    name: 'login',
    open: async (page) => {
      await page.goto('/login');
      await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
    },
  },
  {
    name: 'Command Center start screen',
    open: async (page) => {
      // The 3D map keeps drawing behind the dialog, so axe needs more time when many tests run at once.
      test.slow();
      await page.goto('/command');
      await expect(page.getByRole('dialog', { name: 'Command Center' })).toBeVisible();
    },
  },
  {
    name: 'Command Center in game, whole country',
    open: async (page) => {
      await playCommandGame(page);
      await pauseOnDay(page, 120);
      await expect(page.locator('.top-city').first()).toBeVisible();
    },
  },
  {
    name: 'Command Center in game, one city',
    open: async (page) => {
      await playCommandGame(page);
      await pauseOnDay(page, 120);
      await page.locator('.top-city').first().click();
      await expect(page.getByText('Hospital capacity')).toBeVisible();
    },
  },
  {
    name: 'Command Center end report',
    open: async (page) => {
      await playCommandGame(page);
      await expect(page.locator('.grade')).toBeVisible({ timeout: 60_000 });
      // The grade grows in and the numbers count up for 1.4 s.
      await page.waitForTimeout(1_600);
    },
  },
  {
    name: 'Command Center, watching a leaderboard game',
    open: async (page) => {
      test.slow();
      await page.goto('/leaderboard');
      await page.getByRole('link', { name: 'Watch : Host' }).click();
      await page.getByRole('button', { name: 'Pause' }).click();
      await page.getByRole('slider', { name: 'Day' }).fill('90');
      await expect(page.locator('.hud-day-value')).toContainText('90');
    },
  },
  {
    name: 'leaderboard with your own game on it',
    open: async (page) => {
      await page.addInitScript((t) => localStorage.setItem('viralnet.token', t), playerToken());
      await page.goto('/leaderboard');
      await expect(page.getByRole('table').getByText('you')).toBeVisible();
    },
  },
  {
    name: 'leaderboard, daily challenge',
    open: async (page) => {
      await page.goto('/leaderboard');
      await page.getByRole('button', { name: 'Yesterday' }).click();
      await expect(page.getByText('No games for this day yet')).toBeVisible();
    },
  },
  {
    name: 'profile with a game and an achievement',
    open: async (page) => {
      await page.addInitScript((t) => localStorage.setItem('viralnet.token', t), playerToken());
      await page.goto('/profile');
      await expect(page.locator('.ach.earned').first()).toBeVisible();
      await expect(page.locator('vn-profile-stats .kpi').first()).toBeVisible();
    },
  },
  {
    name: 'account settings with field errors',
    open: async (page) => {
      await page.addInitScript((t) => localStorage.setItem('viralnet.token', t), playerToken());
      await page.goto('/profile/settings');
      await page.getByRole('button', { name: 'Change password' }).click();
      await expect(page.getByText('At least 8 characters')).toBeVisible();
    },
  },
  {
    name: 'admin with activity, roles, diseases and regions',
    open: async (page) => {
      await page.addInitScript((t) => localStorage.setItem('viralnet.token', t), adminToken());
      await page.goto('/admin');
      await expect(page.locator('.kpi').first()).toBeVisible();
      await expect(page.getByRole('combobox').first()).toBeVisible();
      await expect(page.getByRole('cell', { name: /Skopje/ }).first()).toBeVisible();
      await page.getByText('The numbers as a table').click();
    },
  },
  {
    name: 'multiplayer lobby',
    open: async (page) => {
      await page.addInitScript((t) => localStorage.setItem('viralnet.token', t), playerToken());
      await page.goto('/multiplayer');
      await expect(page.getByRole('button', { name: 'Create a room' })).toBeVisible();
    },
  },
  {
    name: 'multiplayer waiting room',
    open: async (page) => {
      await page.addInitScript((t) => localStorage.setItem('viralnet.token', t), playerToken());
      await page.goto('/multiplayer');
      await page.getByRole('button', { name: 'Create a room' }).click();
      await expect(page.locator('.room-code')).toHaveText(/^[A-Z]{5}$/);
    },
  },
  {
    name: 'audience mode form',
    open: async (page) => {
      await page.addInitScript((t) => localStorage.setItem('viralnet.token', t), playerToken());
      await page.goto('/audience');
      await expect(page.getByRole('button', { name: 'Show the QR code' })).toBeVisible();
    },
  },
  {
    name: 'register with its error messages',
    open: async (page) => {
      await page.goto('/register');
      await page.getByRole('button', { name: 'Create account' }).click();
      await expect(page.getByText(/Enter a valid email address/).first()).toBeVisible();
    },
  },
];

for (const theme of ['dark', 'light'] as const) {
  for (const screen of [
    { name: 'computer', viewport: { width: 1280, height: 800 } },
    { name: 'phone', viewport: { width: 390, height: 844 } },
  ]) {
    test.describe(`axe: ${theme} theme, ${screen.name}`, () => {
      test.use({ viewport: screen.viewport });
      test.beforeEach(async ({ page }) => {
        await page.addInitScript((t) => localStorage.setItem('viralnet-theme', t), theme);
      });

      for (const { name, open } of PAGES) {
        test(name, async ({ page }) => {
          await open(page);
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
          await expectNoAxeProblems(page);
        });
      }
    });
  }
}

test.describe('Keyboard (NFR-04)', () => {
  test('"Skip to content" jumps over the menu and stays on the same page', async ({ page }) => {
    await page.goto('/lab');
    await waitForLabResult(page);

    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();

    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/lab$/);
    await expect(page.locator('main')).toBeFocused();

    // The next Tab lands on the first control of the Lab, not on the logo or the menu.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('radio', { name: /COVID-19/ })).toBeFocused();
  });

  test('the disease choice works with the arrow keys and is one Tab stop', async ({ page }) => {
    await page.goto('/lab');
    await waitForLabResult(page);
    const radios = page.getByRole('radiogroup', { name: 'Disease' }).getByRole('radio');
    const count = await radios.count();
    expect(count).toBeGreaterThan(2);

    await radios.first().focus();
    await expect(radios.first()).toHaveAttribute('aria-checked', 'true');

    await page.keyboard.press('ArrowRight');
    await expect(radios.nth(1)).toBeFocused();
    await expect(radios.nth(1)).toHaveAttribute('aria-checked', 'true');
    await expect(radios.first()).toHaveAttribute('aria-checked', 'false');

    await page.keyboard.press('End');
    await expect(radios.last()).toBeFocused();
    await expect(radios.last()).toHaveAttribute('aria-checked', 'true');

    // From the last one, Right goes round to the first.
    await page.keyboard.press('ArrowRight');
    await expect(radios.first()).toBeFocused();
    await expect(radios.first()).toHaveAttribute('aria-checked', 'true');

    // Only the chosen disease can be reached with Tab, so Tab leaves the group.
    await expect(radios.nth(1)).toHaveAttribute('tabindex', '-1');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('slider', { name: /R₀/ })).toBeFocused();
  });

  test('sliders move with the arrow keys and read out their value', async ({ page }) => {
    await page.goto('/lab');
    await waitForLabResult(page);
    const r0 = page.getByRole('slider', { name: /R₀/ });
    await expect(r0).toHaveAttribute('aria-valuetext', '2.8');

    await r0.focus();
    await page.keyboard.press('ArrowRight');
    await expect(r0).toHaveAttribute('aria-valuetext', '2.9');
    await expect(page.getByText('custom', { exact: true })).toBeVisible();
  });

  test('measures can be added, named and removed with the keyboard', async ({ page }) => {
    await page.goto('/lab');
    await waitForLabResult(page);

    await page.getByRole('button', { name: '+ Lockdown' }).focus();
    await page.keyboard.press('Enter');
    const from = page.getByRole('spinbutton', { name: 'Lockdown: From day' });
    const to = page.getByRole('spinbutton', { name: 'Lockdown: To day' });
    await expect(from).toBeVisible();
    await expect(to).toBeVisible();

    await from.focus();
    await page.keyboard.press('ArrowUp');
    await expect(from).toHaveValue(/^\d+$/);

    await page.getByRole('button', { name: 'Remove: Lockdown' }).focus();
    await page.keyboard.press('Enter');
    await expect(from).toHaveCount(0);
  });
});

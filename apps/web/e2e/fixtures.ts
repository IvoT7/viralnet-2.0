import { test as base, expect, type Page } from '@playwright/test';

export { expect, type Page };

interface Fixtures {
  /** Messages that may appear in the browser console without failing the test (default: none). */
  allowedConsole: RegExp[];
  /** Every console error and uncaught exception of the test. The test fails if any is left at the end. */
  consoleErrors: string[];
}

/**
 * Our `test`: like Playwright's, plus two safety nets for every test.
 * - The site starts in English (tests read better), unless a test sets another language, and
 *   without the guide of the first game.
 * - Any error in the browser console or any uncaught exception fails the test.
 */
export const test = base.extend<Fixtures>({
  allowedConsole: [[], { option: true }],
  consoleErrors: [
    async ({ page, allowedConsole }, use) => {
      const errors: string[] = [];
      page.on('console', (message) => {
        if (message.type() !== 'error') return;
        const text = message.text();
        if (!allowedConsole.some((pattern) => pattern.test(text))) errors.push(text);
      });
      page.on('pageerror', (error) => errors.push(`Uncaught: ${error.message}`));
      await use(errors);
      expect(errors, 'errors in the browser console').toEqual([]);
    },
    { auto: true },
  ],
  page: async ({ page }, use) => {
    // The production build knows only the address of the real API. The tests must not touch that one.
    if (process.env['E2E_BUILD']) {
      await page.route('https://viralnet-api.onrender.com/**', async (route) => {
        const url = route.request().url().replace('https://viralnet-api.onrender.com', 'http://localhost:3001');
        await route.fulfill({ response: await route.fetch({ url }) });
      });
    }
    await page.addInitScript(() => {
      if (!localStorage.getItem('viralnet-lang')) localStorage.setItem('viralnet-lang', 'en');
      // The Command Center's guide pauses a first game; guide.e2e.ts turns it on again.
      if (!localStorage.getItem('viralnet.guide')) localStorage.setItem('viralnet.guide', 'seen');
    });
    await use(page);
  },
});

/** Waits until the Lab has finished its runs (the green "N runs · X ms in a Web Worker" badge). */
export async function waitForLabResult(page: Page, runs = 50): Promise<void> {
  await expect(page.getByText(new RegExp(`^${runs} runs · .* ms in a Web Worker$`))).toBeVisible();
}

/** The big number of the KPI card whose label is exactly `label`. */
export function kpiValue(page: Page, label: string) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return (
    page
      .locator('.kpi')
      // The label may start with an icon (📅 Peak day), so match the end of it.
      .filter({
        has: page.locator('.kpi-label', { hasText: new RegExp(`(^|\\s)${escaped}\\s*$`) }),
      })
      .locator('.kpi-value')
  );
}

/** Reads an English number as the site shows it: "1,234", "182.3K", "1.2M", "45%". */
export function parseShown(text: string | null): number {
  const match = /(-?[\d,.]+)\s*([KMB%]?)/.exec(text ?? '');
  if (!match) throw new Error(`No number in "${text}"`);
  const value = Number(match[1].replace(/,/g, ''));
  const scale: Record<string, number> = { K: 1e3, M: 1e6, B: 1e9, '%': 0.01, '': 1 };
  return value * scale[match[2]];
}

/** The page is not wider than the screen (no sideways scrolling). */
export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  // Not innerWidth: a phone (`isMobile`) zooms out until the page fits, and then innerWidth grows with it.
  const screen = page.viewportSize()!.width;
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width, 'page is wider than the screen').toBeLessThanOrEqual(screen);
}

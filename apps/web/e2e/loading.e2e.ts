import { expect, test, waitForLabResult, type Page } from './fixtures';

/**
 * Pages must not jump while they load. The browser itself measures it: "cumulative layout shift"
 * (CLS, one of Google's Core Web Vitals), where 0 is perfect and up to 0.1 counts as good.
 */
interface LayoutShift extends PerformanceEntry {
  value: number;
  hadRecentInput: boolean;
}

async function layoutShift(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let total = 0;
        const add = (entries: PerformanceEntryList) => {
          for (const e of entries as LayoutShift[]) if (!e.hadRecentInput) total += e.value;
        };
        // `buffered` also delivers everything that happened since the page opened.
        const observer = new PerformanceObserver((list) => add(list.getEntries()));
        observer.observe({ type: 'layout-shift', buffered: true });
        setTimeout(() => {
          add(observer.takeRecords());
          resolve(total);
        }, 300);
      }),
  );
}

const PAGES: { path: string; ready: (page: Page) => Promise<void> }[] = [
  { path: '/', ready: (page) => expect(page.getByRole('heading', { level: 1 })).toBeVisible() },
  { path: '/lab', ready: (page) => waitForLabResult(page) },
  {
    path: '/data',
    ready: (page) => expect(page.getByText(/With no change in behaviour/)).toBeVisible(),
  },
];

for (const screen of [
  { name: 'computer', viewport: { width: 1280, height: 800 } },
  { name: 'phone', viewport: { width: 390, height: 844 } },
]) {
  test.describe(`Loading, ${screen.name}`, () => {
    test.use({ viewport: screen.viewport });

    for (const { path, ready } of PAGES) {
      test(`${path} does not jump while it loads, and ends with the footer`, async ({ page }) => {
        await page.goto(path);
        await ready(page);
        await expect(page.getByRole('contentinfo')).toBeAttached();
        expect(await layoutShift(page), 'layout shift (CLS)').toBeLessThan(0.1);
      });
    }
  });
}

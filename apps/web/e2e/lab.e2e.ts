import { readFile } from 'node:fs/promises';
import { expect, kpiValue, parseShown, test, waitForLabResult } from './fixtures';

test.describe('Simulation Lab (FR-03–07)', () => {
  test('runs 50 simulations in a Web Worker as soon as it opens', async ({ page }) => {
    await page.goto('/lab');
    await waitForLabResult(page);
    for (const kpi of ['Peak infected', 'Peak day', 'Deaths']) {
      await expect(kpiValue(page, kpi)).not.toHaveText('');
    }
    await expect(page.getByRole('img', { name: 'Epidemic chart' })).toBeVisible();
  });

  test('the simulation runs outside the page, so nothing freezes (NFR-01)', async ({ page }) => {
    // Without a worker the Lab calculates in the page itself and shows the same numbers.
    const started = page.waitForEvent('worker');
    await page.goto('/lab');
    const worker = await started;
    await waitForLabResult(page);
    expect(page.workers()).toContain(worker);

    const closed = worker.waitForEvent('close');
    await page.getByRole('link', { name: 'Command Center' }).first().click();
    await closed;
  });

  test('a lockdown on the timeline runs again and lowers the peak', async ({ page }) => {
    await page.goto('/lab');
    await waitForLabResult(page);
    const peak = kpiValue(page, 'Peak infected');
    const before = parseShown(await peak.textContent());

    await page.getByRole('button', { name: '+ Lockdown' }).click();
    await expect(page.locator('.measure', { hasText: 'Lockdown' })).toBeVisible();
    await expect.poll(async () => parseShown(await peak.textContent())).toBeLessThan(before);
    await waitForLabResult(page);
  });

  test('pins two scenarios and compares them', async ({ page }) => {
    await page.goto('/lab');
    await waitForLabResult(page);
    await page.getByRole('button', { name: 'Pin to compare' }).click();
    await expect(page.getByText('Scenario A pinned for comparison')).toBeVisible();

    await page.getByRole('radio', { name: /Seasonal flu/ }).click();
    await expect(page.getByRole('radio', { name: /Seasonal flu/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await waitForLabResult(page);
    await page.getByRole('button', { name: 'Pin to compare' }).click();

    await expect(page.getByRole('tab', { name: /Compare/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByRole('tab', { name: /Compare/ })).toContainText('(2)');
    await expect(page.locator('.pin')).toHaveCount(2);
  });

  test('people already immune make the outbreak smaller, and too many is an error', async ({
    page,
  }) => {
    await page.goto('/lab');
    await waitForLabResult(page);
    const everInfected = kpiValue(page, 'Ever infected');
    const before = parseShown(await everInfected.textContent());
    await page.getByLabel('Already immune').fill('40');
    await expect
      .poll(async () => parseShown(await everInfected.textContent()))
      .toBeLessThan(before - 0.25);
    await waitForLabResult(page);

    await page.getByLabel('Residents').fill('1000');
    await page.getByLabel('Initially infected').fill('700');
    await expect(
      page.getByText(
        'Infected and already immune people together cannot be more than the residents.',
      ),
    ).toBeVisible();
  });

  test('a wrong population shows an error instead of running', async ({ page }) => {
    await page.goto('/lab');
    await waitForLabResult(page);
    await page.getByLabel('Residents').fill('10');
    await expect(page.getByText('Population must be between 1,000 and 10 million.')).toBeVisible();
    await expect(page.getByText('Fix the errors in the settings')).toBeVisible();
  });

  test.describe('sharing', () => {
    test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

    test('a shared link opens the same scenario in a new tab', async ({ page, context }) => {
      await page.goto('/lab');
      await waitForLabResult(page);
      await page.getByRole('radio', { name: /Measles/ }).click();
      await page.getByRole('button', { name: '+ Vaccination' }).click();
      await waitForLabResult(page);

      await page.getByRole('button', { name: /Share/ }).click();
      await expect(page.getByText('Link copied')).toBeVisible();
      const link = await page.evaluate(() => navigator.clipboard.readText());
      expect(link).toContain('/lab?s=');

      const other = await context.newPage();
      await other.goto(link);
      await expect(other.getByText('Shared scenario loaded')).toBeVisible();
      await expect(other.getByRole('radio', { name: /Measles/ })).toHaveAttribute(
        'aria-checked',
        'true',
      );
      await expect(other.locator('.measure', { hasText: 'Vaccination' })).toBeVisible();
      await waitForLabResult(other);
    });
  });

  test('downloads the results as CSV and as a PDF report', async ({ page }) => {
    await page.goto('/lab');
    await waitForLabResult(page);

    const [csv] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /CSV/ }).click(),
    ]);
    expect(csv.suggestedFilename()).toMatch(/\.csv$/);
    const csvText = await readFile(await csv.path(), 'utf8');
    expect(csvText.split('\n').length).toBeGreaterThan(100);

    const [pdf] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /PDF/ }).click(),
    ]);
    expect(pdf.suggestedFilename()).toMatch(/\.pdf$/);
    const pdfBytes = await readFile(await pdf.path());
    expect(pdfBytes.subarray(0, 5).toString()).toBe('%PDF-');
    await expect(page.getByText('PDF report downloaded')).toBeVisible();
  });

  test('saves to the server, which runs it again and gets the same result', async ({
    page,
    context,
  }) => {
    await page.goto('/lab');
    await waitForLabResult(page);
    const name = `Browser test ${Date.now()}`;
    await page.getByLabel('Scenario name').fill(name);
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(
      page.getByRole('status').filter({ hasText: 'The server ran it with the same engine' }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/lab\?id=\w+/);
    const short = page.url();
    await expect(page.getByRole('button', { name: new RegExp(`^Open: ${name}`) })).toBeVisible();

    // The short link works in a fresh tab.
    const other = await context.newPage();
    await other.goto(short);
    await expect(other.getByText(`Loaded: ${name}`)).toBeVisible();
    await waitForLabResult(other);
    await other.close();

    // A guest's scenario can be deleted from "My scenarios".
    await page.getByRole('button', { name: `Delete: ${name}` }).click();
    await expect(page.getByText('Scenario deleted')).toBeVisible();
    await expect(page.getByRole('button', { name: new RegExp(`^Open: ${name}`) })).toHaveCount(0);
  });
});

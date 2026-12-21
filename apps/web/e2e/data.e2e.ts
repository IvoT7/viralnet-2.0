import type { Page } from '@playwright/test';
import { expect, kpiValue, test, waitForLabResult } from './fixtures';

const r0Kpi = (page: Page) => kpiValue(page, 'R₀');

test.describe('Real data (/data)', () => {
  test('loads the COVID-19 numbers for Macedonia from the API', async ({ page }) => {
    await page.goto('/data');
    await expect(page).toHaveTitle('Real data · ViralNet');
    await expect(kpiValue(page, 'Reported cases')).toHaveText('350,924');
    await expect(kpiValue(page, 'Deaths')).toHaveText('9,978');
    await expect(page.getByRole('img', { name: 'Cases and deaths per week' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Our World in Data (WHO)' })).toHaveAttribute(
      'href',
      /ourworldindata|github\.com\/owid/,
    );
  });

  test('estimates R₀ for a wave, and a faster wave gives a higher R₀', async ({ page }) => {
    await page.goto('/data');
    await expect(page.getByRole('button', { name: 'Autumn 2020' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(r0Kpi(page)).toHaveText('1.66');

    await page.getByRole('button', { name: 'Delta, summer 2021' }).click();
    await expect(page.getByRole('button', { name: 'Delta, summer 2021' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect.poll(async () => Number(await r0Kpi(page).textContent())).toBeGreaterThan(3);
  });

  test('says so when the dates are in the wrong order', async ({ page }) => {
    await page.goto('/data');
    await expect(r0Kpi(page)).toHaveText('1.66');
    await page.getByLabel('From (week to)').fill('2021-01-03');
    await page.getByLabel('From (week to)').dispatchEvent('change');
    await expect(page.getByText('The "From" date must be before "To".')).toBeVisible();
  });

  test.describe('a window that is too short', () => {
    // The API answers 400 on purpose; the browser logs that as an error.
    test.use({ allowedConsole: [/status of 400/] });

    test('asks for a longer window', async ({ page }) => {
      await page.goto('/data');
      await expect(r0Kpi(page)).toHaveText('1.66');
      await page.getByLabel('From (week to)').fill('2020-11-01');
      await page.getByLabel('From (week to)').dispatchEvent('change');
      await expect(
        page.getByText('Pick a longer window: at least 3 weeks with reported cases are needed.'),
      ).toBeVisible();
    });
  });

  test('runs the model against reality and opens the same scenario in the Lab', async ({
    page,
  }) => {
    await page.goto('/data');
    await expect(page.getByText(/With no change in behaviour, the model reaches/)).toBeVisible();
    await expect(page.getByRole('img', { name: 'Simulation against reality' })).toBeVisible();

    await page.getByRole('link', { name: /Open in the Lab/ }).click();
    await expect(page).toHaveURL(/\/lab\?s=/);
    await expect(page.getByText('Shared scenario loaded')).toBeVisible();
    await expect(page.getByLabel('Residents')).toHaveValue('1836713');
    await waitForLabResult(page);
  });
});

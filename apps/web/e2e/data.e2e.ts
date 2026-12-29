import type { Page } from '@playwright/test';
import { expect, kpiValue, test, waitForLabResult } from './fixtures';

const r0Kpi = (page: Page) => kpiValue(page, 'R₀');

test.describe('Real data (/data) (FR-14, FR-15)', () => {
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
    // The growth shows Rₜ 1.66; about 4% were immune after spring and summer, so R₀ = 1.66 / 0.96.
    await expect(page.getByText('Rₜ 1.66 at the start, 4% already immune')).toBeVisible();
    await expect(r0Kpi(page)).toHaveText('1.73');

    await page.getByRole('button', { name: 'Delta, summer 2021' }).click();
    await expect(page.getByRole('button', { name: 'Delta, summer 2021' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByText(/Rₜ 3\.\d\d at the start, 34% already immune/)).toBeVisible();
    await expect.poll(async () => Number(await r0Kpi(page).textContent())).toBeGreaterThan(5);
  });

  test('"already immune" changes R₀ but not the growth it came from', async ({ page }) => {
    await page.goto('/data');
    await expect(r0Kpi(page)).toHaveText('1.73');
    const immune = page.getByLabel('Already immune at the start');
    await immune.fill('60');
    // 1.6625 / (1 − 0.6) = 4.16
    await expect(r0Kpi(page)).toHaveText('4.16');
    await expect(page.getByText('Rₜ 1.66 at the start, 60% already immune')).toBeVisible();
    // The "what if" R₀ slider follows (in steps of 0.05).
    await expect(page.getByLabel('R₀', { exact: true })).toHaveValue('4.15');
    await immune.fill('0');
    await expect(r0Kpi(page)).toHaveText('1.66');
  });

  test('says so when the dates are in the wrong order', async ({ page }) => {
    await page.goto('/data');
    await expect(r0Kpi(page)).toHaveText('1.73');
    await page.getByLabel('From (week to)').fill('2021-01-03');
    await page.getByLabel('From (week to)').dispatchEvent('change');
    await expect(page.getByText('The "From" date must be before "To".')).toBeVisible();
  });

  test.describe('a window that is too short', () => {
    // The API answers 400 on purpose; the browser logs that as an error.
    test.use({ allowedConsole: [/status of 400/] });

    test('asks for a longer window', async ({ page }) => {
      await page.goto('/data');
      await expect(r0Kpi(page)).toHaveText('1.73');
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
    await expect(page.getByLabel('Already immune')).toHaveValue('4');
    await waitForLabResult(page);
  });

  test("compares the model's deaths with the reported deaths, and IFR moves them", async ({
    page,
  }) => {
    await page.goto('/data');
    await expect(page.getByRole('img', { name: 'Deaths: model against reality' })).toBeVisible();
    const verdict = page.getByText(
      /In these \d+ weeks [\d,]+ deaths were reported\. The model, with no measures, gives/,
    );
    await expect(verdict).toBeVisible();
    const modelDeaths = async () => {
      const match = /gives ([\d,]+)/.exec((await verdict.textContent()) ?? '');
      return Number(match?.[1].replace(/,/g, ''));
    };
    const before = await modelDeaths();
    expect(before).toBeGreaterThan(0);
    await page.getByLabel('IFR (share of infected who die)').fill('1.2');
    await expect.poll(modelDeaths).toBeGreaterThan(before * 1.6);
  });
});

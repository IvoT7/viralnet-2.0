import { expect, test } from './fixtures';

/** The admin page (FR-16, FR-17). Diseases are in diseases.e2e.ts, the charts in statistics.e2e.ts. */
test.describe('Admin (FR-16, FR-17)', () => {
  // The browser writes this one itself when the server refuses a name that is taken.
  test.use({ allowedConsole: [/status of 409/] });

  test.beforeEach(async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('viralnet.token', t), process.env['E2E_ADMIN_TOKEN']!);
    await page.goto('/admin');
  });

  test('adds a region, changes it and deletes it', async ({ page }) => {
    const section = page.locator('vn-admin-regions');
    const row = (name: string) => section.getByRole('row').filter({ hasText: name });
    // The cities of the model are there, without buttons.
    await expect(row('Skopje')).toContainText('526,502');
    await expect(row('Skopje').getByRole('button')).toHaveCount(0);

    await section.getByLabel('Name').fill('Krushevo');
    await section.getByLabel('Residents').fill('8385');
    await section.getByLabel('Hospital beds').fill('10');
    await section.getByRole('button', { name: 'Save' }).click();
    await expect(row('Krushevo')).toContainText('8,385');

    // The same name again is refused, and what was typed stays.
    await section.getByLabel('Name').fill('Krushevo');
    await section.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('That name already exists.')).toBeVisible();
    await expect(section.getByLabel('Name')).toHaveValue('Krushevo');

    await row('Krushevo').getByRole('button', { name: /^Edit/ }).click();
    await section.getByLabel('Hospital beds').fill('25');
    await section.getByRole('button', { name: 'Save' }).click();
    await expect(row('Krushevo').getByRole('cell').nth(2)).toHaveText('25');

    page.once('dialog', (d) => void d.dismiss());
    await row('Krushevo').getByRole('button', { name: /^Delete/ }).click();
    await expect(row('Krushevo')).toBeVisible();
    page.once('dialog', (d) => void d.accept());
    await row('Krushevo').getByRole('button', { name: /^Delete/ }).click();
    await expect(row('Krushevo')).toHaveCount(0);
  });

  test('a new admin gets in at once, and a former one is out at once', async ({ page, browser }) => {
    const other = await (await browser.newContext()).newPage();
    await other.addInitScript((t) => {
      localStorage.setItem('viralnet.token', t);
      localStorage.setItem('viralnet-lang', 'en');
    }, process.env['E2E_HOST_TOKEN']!);
    const users = other.getByRole('heading', { name: /^Users \(\d+\)/ });

    const role = page.getByLabel('Role: Host');
    await role.selectOption('admin');
    await expect(page.getByRole('status').filter({ hasText: 'Host' })).toBeVisible();
    await other.goto('/admin');
    await expect(users).toBeVisible();

    await role.selectOption('user');
    await expect(role).toHaveValue('user');
    await expect(async () => {
      await other.goto('/admin');
      await expect(other).not.toHaveURL(/\/admin$/, { timeout: 2000 });
    }).toPass();
    await expect(users).toHaveCount(0);
    await other.context().close();
  });
});

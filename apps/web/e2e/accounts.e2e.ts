import { expect, test, waitForLabResult } from './fixtures';

test.describe('Accounts (with the Lab)', () => {
  test('register, save a scenario as your own, see it on the profile, log out', async ({
    page,
  }) => {
    const email = `browser-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
    await page.goto('/register');
    await page.getByLabel('Display name').fill('Browser Test');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('a-long-password-123');
    await page.getByLabel('Repeat the password').fill('a-long-password-123');
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page.getByRole('link', { name: 'My profile' })).toBeVisible();

    await page.goto('/lab');
    await waitForLabResult(page);
    await page.getByLabel('Scenario name').fill('My own scenario');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'The server ran it with the same engine' }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'My profile' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Browser Test' })).toBeVisible();
    await expect(page.getByRole('link', { name: /My own scenario/ })).toBeVisible();

    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible();
  });

  test.describe('wrong password', () => {
    // The API answers 401 on purpose; the browser logs that as an error.
    test.use({ allowedConsole: [/status of 401/] });

    test('says that the email or password is wrong', async ({ page }) => {
      await page.goto('/login');
      await page.getByLabel('Email').fill('nobody@example.com');
      await page.getByLabel('Password').fill('wrong-password-123');
      await page.getByRole('button', { name: 'Log in' }).last().click();
      await expect(page.getByRole('alert')).toHaveText('Wrong email or password');
    });
  });

  test('the profile page needs a login', async ({ page }) => {
    await page.goto('/profile');
    await expect(page).toHaveURL(/\/login/);
  });
});

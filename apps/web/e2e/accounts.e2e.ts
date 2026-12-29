import { expect, test, waitForLabResult } from './fixtures';

test.describe('Accounts (with the Lab) (FR-01, FR-02, FR-07)', () => {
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

  test.describe('account settings', () => {
    // The API answers 401 to the device that was logged out and 403 to a wrong password, on purpose.
    test.use({ allowedConsole: [/status of 40[13]/] });

    test('change the name and the password, log out the other device, delete the account', async ({ page, browser }) => {
      const email = `settings-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
      const res = await page.request.post('http://localhost:3001/api/auth/register', {
        data: { email, password: 'password123', displayName: 'Old name' },
      });
      const { token } = (await res.json()) as { token: string };
      const other = await (await browser.newContext()).newPage();
      for (const p of [page, other]) {
        await p.goto('/');
        await p.evaluate((t) => {
          localStorage.setItem('viralnet.token', t);
          localStorage.setItem('viralnet-lang', 'en');
        }, token);
      }

      await page.goto('/profile');
      await page.getByRole('link', { name: 'Account settings' }).click();
      await page.getByLabel('Other players see this name').fill('New name');
      await page.getByRole('button', { name: 'Save name' }).click();
      await expect(page.getByRole('link', { name: /New name/ })).toBeVisible();

      await page.getByLabel('Current password').fill('wrong-password');
      await page.getByLabel('New password', { exact: true }).fill('new-password-1');
      await page.getByLabel('Repeat the new password').fill('new-password-1');
      await page.getByRole('button', { name: 'Change password' }).click();
      await expect(page.getByRole('alert')).toHaveText('Wrong password');
      await page.getByLabel('Current password').fill('password123');
      await page.getByRole('button', { name: 'Change password' }).click();
      await expect(page.getByText('Your password was changed')).toBeVisible();

      await other.goto('/profile');
      await expect(other).toHaveURL(/\/login/);
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Account settings' })).toBeVisible();

      page.on('dialog', (d) => void d.accept());
      await page.getByLabel('Your password, to confirm').fill('new-password-1');
      await page.getByRole('button', { name: 'Delete my account for good' }).click();
      await expect(page.getByText('Your account was deleted')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible();
      await other.context().close();
    });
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

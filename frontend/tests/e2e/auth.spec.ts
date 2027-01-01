import { expect } from '@playwright/test';
import { HOME, login, logout, newCustomer, openAccountMenu, register, test, uniqueEmail } from './helpers';

test('register → sign in → navbar shows the user → logout → login again', async ({ page }) => {
  await page.goto('/register');
  await expect(page.locator('.register-card .auth-title')).toHaveText('Create your account');
  for (const path of ['/terms', '/privacy']) await expect(page.locator(`.register-card a[href$="${path}"]`)).toHaveAttribute('target', '_blank');
  const email = await newCustomer(page, 'E2E Seeker');
  await openAccountMenu(page);
  await expect(page.locator('.user-menu-name')).toHaveText('E2E Seeker');
  await expect(page.locator('.navbar a[href$="/my-books"]')).toBeVisible();

  await page.reload();
  await logout(page);
  await login(page, email, 'wrong-pass');
  await expect(page.locator('.login-card .alert-danger')).toHaveText('Invalid email or password');
  await login(page, email);
  await expect(page).toHaveURL(HOME);
});

test('protected page redirects to login and returns after login', async ({ page }) => {
  const email = await newCustomer(page, 'Return Tester');
  await logout(page);
  await page.goto('/my-books');
  await expect(page).toHaveURL(/\/login$/);
  await login(page, email);
  await expect(page).toHaveURL(/\/my-books$/);
});

test('registering twice gives the same answer and keeps the first password', async ({ page }) => {
  const email = uniqueEmail();
  await register(page, email, 'First');
  await register(page, email, 'Second');
  await page.goto('/login');
  await login(page, email);
  await expect(page).toHaveURL(HOME);
  await openAccountMenu(page);
  await expect(page.locator('.user-menu-name')).toHaveText('First');
});

test('forgot password confirms without revealing whether the email exists', async ({ page }) => {
  await page.goto('/forgot-password');
  await page.fill('#email', 'nobody-here@example.com');
  await page.click('button:has-text("Send reset link")');
  await expect(page.locator('.forget-card .alert-success')).toContainText('Check Your Email');
});

test('reset link without a token shows the invalid state', async ({ page }) => {
  await page.goto('/reset-password');
  await expect(page.locator('.reset-card')).toContainText('Invalid reset link parameters.');
  await expect(page.locator('.reset-card h3')).toHaveText('Invalid Reset Link');
});

test('legacy PHP URLs redirect to the new routes', async ({ page }) => {
  await page.goto('/forget.php');
  await expect(page).toHaveURL(/\/forgot-password$/);
  await page.goto('/Courses.php');
  await expect(page).toHaveURL(/\/courses$/);
});

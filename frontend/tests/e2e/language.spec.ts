import { expect, test } from '@playwright/test';
import { newCustomer } from './helpers';

const LANG_KEY = 'sanyod.lang';

test('the switch opens the same page in the other language and remembers it', async ({ page }) => {
  await page.goto('/courses?from=test');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.locator('.lang-switch a', { hasText: 'हिन्दी' }).click();
  await expect(page).toHaveURL(/\/hi\/courses\?from=test$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(page.locator('.navbar a[href="/hi/books"]')).toHaveText('पुस्तकें');

  // Links without a language code follow the choice; a link with one changes it.
  await page.goto('/about');
  await expect(page).toHaveURL(/\/hi\/about$/);
  await page.goto('/en/about');
  await expect(page).toHaveURL(/[^i]\/about$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.goto('/contact');
  await expect(page).toHaveURL(/[^i]\/contact$/);
});

test('login and the way back stay in Hindi', async ({ page }) => {
  await newCustomer(page);
  await page.evaluate((k) => localStorage.setItem(k, 'hi'), LANG_KEY);
  await page.goto('/my-orders');
  await expect(page).toHaveURL(/\/hi\/my-orders$/);
  await page.waitForLoadState('networkidle'); // every answer renews the cookie
  await page.context().clearCookies();
  await page.reload();
  await expect(page).toHaveURL(/\/hi\/login$/);
});

test('the admin panel is always in English at /admin', async ({ page }) => {
  await page.goto('/hi/admin/login');
  await expect(page).toHaveURL(/[^i]\/admin\/login$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

for (const path of ['/', '/courses', '/books', '/health', '/about', '/contact', '/spirituality/library', '/login']) {
  test(`Hindi page ${path} fits the screen and has no errors`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`/hi${path}`);
    await expect(page.locator('main h1').first()).toBeVisible();
    await expect(page.locator('.lang-switch')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}

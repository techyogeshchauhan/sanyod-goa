import { expect } from '@playwright/test';
import { newCustomer, test } from './helpers';

const LANG_KEY = 'sanyod.lang';

// A first visit: no language chosen yet.
test.use({ storageState: { cookies: [], origins: [] } });

test('the switch opens the same page in the other language and remembers it', async ({ page }) => {
  await page.goto('/courses?from=test');
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(page.locator('.navbar a[href="/books"]')).toHaveText('पुस्तकें');
  await page.locator('.lang-switch a', { hasText: 'English' }).click();
  await expect(page).toHaveURL(/\/en\/courses\?from=test$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('.navbar a[href="/en/books"]')).toHaveText('Books');

  // Links without a language code follow the choice; a link with one changes it.
  await page.goto('/about');
  await expect(page).toHaveURL(/\/en\/about$/);
  await page.goto('/hi/about');
  await expect(page).toHaveURL(/[^n]\/about$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await page.goto('/contact');
  await expect(page).toHaveURL(/[^n]\/contact$/);
});

test('search engines find each page in both languages', async ({ page }) => {
  await page.goto('/books');
  const at = (lang: string) => page.locator(`link[rel="alternate"][hreflang="${lang}"]`);
  await expect(at('hi')).toHaveAttribute('href', /[^n]\/books$/);
  await expect(at('en')).toHaveAttribute('href', /\/en\/books$/);
  await expect(at('x-default')).toHaveAttribute('href', /[^n]\/books$/);
  await expect(page).toHaveTitle(/पुस्तकें/);
});

test('login and the way back stay in Hindi', async ({ page }) => {
  await newCustomer(page);
  await page.evaluate((k) => localStorage.setItem(k, 'hi'), LANG_KEY);
  await page.goto('/my-orders');
  await expect(page).toHaveURL(/[^n]\/my-orders$/);
  await page.waitForLoadState('networkidle'); // every answer renews the cookie
  await page.context().clearCookies();
  await page.reload();
  await expect(page).toHaveURL(/[^n]\/login$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
});

test('the admin panel is always in English at /admin', async ({ page }) => {
  await page.goto('/hi/admin/login');
  await expect(page).toHaveURL(/\d\/admin\/login$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

const PAGES = ['/', '/about', '/contact', '/peace-building', '/terms', '/privacy', '/refunds', '/courses', '/courses/emotional-command', '/books', '/health', '/personality-test', '/login', '/register', '/forgot-password'];
for (const path of [...PAGES, ...['indian-knowledge', 'library', 'community', 'personal-guidance'].map((p) => `/spirituality/${p}`)]) {
  test(`Hindi page ${path} fits the screen and has no errors`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(path);
    await expect(page.locator('h1, .auth-title').first()).toContainText(/[\u0900-\u097F]|Emotional Command/);
    await expect(page.locator('.lang-switch')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}

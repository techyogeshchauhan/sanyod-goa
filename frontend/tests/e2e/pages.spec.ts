import { expect, type Page } from '@playwright/test';
import { HOME, newCustomer, test } from './helpers';

// Every route renders real content (no placeholder), without script errors and without
// sideways scrolling, on desktop and mobile.

const PUBLIC = [
  '/',
  '/about',
  '/contact',
  '/peace-building',
  '/terms',
  '/privacy',
  '/refunds',
  '/videos',
  '/spirituality/indian-knowledge',
  '/spirituality/library',
  '/spirituality/community',
  '/spirituality/personal-guidance',
  '/personality-test',
  '/books',
  '/courses',
  '/courses/emotional-command',
  '/health',
  '/login',
  '/register',
  '/forgot-password',
  '/admin/login',
];

const LOGGED_IN = [
  '/programs',
  '/books/patience-in-life',
  '/my-books',
  '/my-orders',
  '/my-courses',
  '/courses/emotional-command/payment',
  '/health/doctors/manoranjan-shau',
];

async function checkPage(page: Page, path: string) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  await expect(page.locator('body')).not.toContainText('This page is being rebuilt');
  await expect(page.locator('.spinner-border')).toHaveCount(0, { timeout: 15_000 });
  // Can the page actually be scrolled sideways? (clipped decorations don't count)
  const overflow = await page.evaluate(() => {
    window.scrollTo(10_000, window.scrollY);
    const x = window.scrollX;
    window.scrollTo(0, window.scrollY);
    return x;
  });
  expect(overflow, `${path} scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(1);
  expect(errors, `${path} script errors`).toEqual([]);
}

for (const path of PUBLIC) {
  test(`public page ${path}`, async ({ page }) => {
    await checkPage(page, path);
  });
}

test('logged-in pages', async ({ page }) => {
  test.setTimeout(120_000);
  await newCustomer(page, 'Page Checker');
  for (const path of LOGGED_IN) await checkPage(page, path);
});

test('legacy PHP links redirect to the new pages', async ({ page }) => {
  await page.goto('/books.php');
  await expect(page).toHaveURL(/\/books$/);
  await page.goto('/course_details.php?subject_id=7');
  await expect(page).toHaveURL(/\/courses\/emotional-command$/);
  // The template Blog page was removed (Q7): old links land on the home page.
  await page.goto('/blog');
  await expect(page).toHaveURL(HOME);
  await page.goto('/blog.php');
  await expect(page).toHaveURL(HOME);
  await page.goto('/health.php');
  await expect(page).toHaveURL(/\/health$/);
});

// The footer used to show under the loading sign and was then pushed away; on Health, sections came in above others.
const PATHS = ['/books', '/courses', '/courses/emotional-command', '/programs', '/health', '/darshan', '/contact', '/spirituality/library'];
for (const [path, topics] of [...PATHS.map((p) => [p, true] as const), ['/health', false] as const]) {
  test(`${path} doesn't jump when its data arrives${topics ? '' : ', without published topics'}`, async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { shift: number };
      w.shift = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) w.shift += (e as PerformanceEntry & { value: number }).value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    let arrive = () => {};
    const slow = new Promise<void>((resolve) => (arrive = resolve));
    await page.route('**/api/**', async (route) => {
      await slow;
      if (!topics && route.request().url().includes('/api/topics/')) await route.fulfill({ json: { data: [] } });
      else await route.continue();
    });
    await page.goto(path);
    await expect(page.locator('main .spinner-border').first()).toBeVisible();
    await expect(page.locator('.site-footer')).not.toBeInViewport();
    await page.waitForTimeout(300); // the loading page has been drawn
    arrive();
    await expect(page.locator('.spinner-border')).toHaveCount(0);
    await page.waitForLoadState('networkidle');
    // Google's limit for a good page (cumulative layout shift)
    expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBeLessThan(0.1);
  });
}

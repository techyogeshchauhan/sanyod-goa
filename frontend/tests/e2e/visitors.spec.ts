import { expect, type Page } from '@playwright/test';
import { limitOutsideRequests, test } from './helpers';

// The counter is shared with every other spec running at the same time, so numbers are compared with ">=".

/** The full number, as a screen reader gets it (the visible one counts up). */
const total = async (page: Page) => Number((await page.locator('.visitor-band .visually-hidden').innerText()).replace(/\D/g, ''));
const reported = (page: Page) => page.waitForResponse((r) => r.url().endsWith('/api/visits') && r.request().method() === 'POST');

test('a browser is counted once, and a second browser raises the number', async ({ page, browser, baseURL, userAgent }) => {
  const [first] = await Promise.all([reported(page), page.goto('/')]);
  expect(await first.headerValue('set-cookie')).toContain('sanyod.visit=');
  await expect(page.locator('.visitor-band')).toBeVisible();
  const before = await total(page);
  expect(before).toBeGreaterThan(0);

  const [again] = await Promise.all([reported(page), page.reload()]);
  expect(again.ok()).toBe(true);
  expect(await again.headerValue('set-cookie') ?? '').not.toContain('sanyod.visit=');

  const other = await browser.newContext({ baseURL, userAgent });
  const second = await other.newPage();
  await limitOutsideRequests(second);
  await second.goto('/');
  await expect(second.locator('.visitor-band')).toBeVisible();
  expect(await total(second)).toBeGreaterThanOrEqual(before + 1);
  await other.close();
});

test('the footer of every page shows the number, in the language of the page', async ({ page }) => {
  for (const [path, label] of [['/contact', /Visitors (since|so far)/], ['/hi/courses', /अब तक के आगंतुक/]] as const) {
    await page.goto(path);
    const line = page.locator('.site-footer .visitor-line');
    await expect(line).toHaveText(label);
    await line.scrollIntoViewIfNeeded();
    const full = await line.locator('.visually-hidden').innerText();
    await expect(line.locator('[aria-hidden=true]').last()).toHaveText(full);
  }
});

test('opening the admin panel is not a visit', async ({ page }) => {
  let visits = 0;
  // The exact path: the dev server also serves the source file /src/api/visits.ts.
  page.on('request', (r) => { if (new URL(r.url()).pathname === '/api/visits') visits++; });
  await page.goto('/admin/login');
  await expect(page.locator('input[type=password]')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(visits).toBe(0);
});

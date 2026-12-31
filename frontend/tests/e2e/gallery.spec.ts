/// <reference types="node" />
import { expect, test } from '@playwright/test';

// This exercises the real upload path. Use an empty disposable database and storage directory.
test.skip(!process.env.E2E_EMPTY_GALLERY || !process.env.E2E_ADMIN_USER || !process.env.E2E_ADMIN_PASSWORD, 'Needs a disposable gallery and admin');
test.skip(({ isMobile }) => isMobile, 'Uses a desktop editor and a separate phone-sized visitor');

test('an admin manages the Hindi and English homepage slideshow', async ({ page, browser, baseURL }) => {
  test.setTimeout(100_000);
  const visitor = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true });
  const errors: string[] = [];
  for (const p of [visitor, page]) p.on('pageerror', (err) => errors.push(err.message));
  expect((await visitor.request.get('/api/admin/gallery')).status()).toBe(401);
  await page.goto('/admin/login');
  await page.fill('#username', process.env.E2E_ADMIN_USER!);
  await page.fill('#password', process.env.E2E_ADMIN_PASSWORD!);
  await page.getByRole('button', { name: 'Login' }).click();
  await page.locator('a[href="/admin/gallery"]').click();
  await expect(page.getByText(/No photos yet/)).toBeVisible();

  const published = page.locator('[name="isPublished"]');
  const image = page.locator('input[name="image"]');
  const save = page.locator('form button[type=submit]');
  const rows = page.locator('article');
  const gallery = visitor.locator('.home-gallery');
  const add = async (name: string, order: number, visible: boolean) => {
    await image.setInputFiles('public/images/SanYod.jpg');
    await page.getByLabel('English caption').fill(name);
    await page.getByLabel('Display order').fill(String(order));
    await published.setChecked(visible);
    await save.click();
    await expect(rows.filter({ hasText: name })).toHaveCount(1);
  };
  await add('First', 2, true);
  await add('Second', 1, false);
  await visitor.goto('/en');
  await expect(gallery.locator('figcaption')).toHaveText('First');
  await expect(gallery.locator('button')).toHaveCount(0);
  expect((await (await visitor.request.get('/api/gallery')).json()).data).toHaveLength(1);
  const hidden = rows.filter({ hasText: 'Second' });
  await hidden.getByText('Edit').click();
  await page.getByLabel('Hindi caption').fill('दूसरा चित्र');
  await image.setInputFiles('public/images/web1.jpg');
  await published.check();
  await save.click();
  await expect(hidden).toContainText('Published');
  await visitor.reload();
  await expect(gallery.locator('figcaption')).toHaveText('Second');
  await gallery.scrollIntoViewIfNeeded();
  await expect(gallery.locator('.gallery-slide[aria-hidden=false] .gallery-photo')).toHaveJSProperty('complete', true);
  await expect(gallery.locator('figcaption')).toHaveText('First', { timeout: 11000 });
  await gallery.getByRole('button', { name: 'Previous photo' }).click();
  await expect(gallery.locator('figcaption')).toHaveText('Second');
  await expect(gallery.getByRole('button', { name: 'Play slideshow' })).toBeVisible();
  await visitor.emulateMedia({ reducedMotion: 'reduce' });
  await visitor.goto('/hi');
  await expect(gallery.locator('figcaption')).toHaveText('दूसरा चित्र');
  await gallery.getByRole('button', { name: 'अगला चित्र' }).press('ArrowRight');
  await expect(gallery.locator('figcaption')).toHaveText('First');
  for (const remaining of [1, 0]) {
    await rows.first().getByText('Delete').click();
    await page.locator('.swal2-confirm').click();
    await expect(rows).toHaveCount(remaining);
  }
  const response = visitor.waitForResponse((r) => r.url().endsWith('/api/gallery'));
  await visitor.reload();
  expect((await (await response).json()).data).toEqual([]);
  await expect(gallery).toHaveCount(0);
  expect(errors).toEqual([]);
  await visitor.close();
});

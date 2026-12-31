/// <reference types="node" />
import { expect } from '@playwright/test';
import { limitOutsideRequests, test } from './helpers';

// Uploads, changes and deletes real photos, so it needs a test site and leaves a gallery with other photos alone.
const { E2E_ADMIN_USER, E2E_ADMIN_PASSWORD } = process.env;
test.skip(!E2E_ADMIN_USER || !E2E_ADMIN_PASSWORD, 'Needs E2E_ADMIN_USER and E2E_ADMIN_PASSWORD');
test.skip(({ isMobile }) => isMobile, 'Uses a desktop admin and a separate phone-sized visitor');

test('an admin manages the slideshow of the home page in Hindi and English', async ({ page, browser, baseURL }) => {
  test.setTimeout(100_000);
  const visitor = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true });
  await limitOutsideRequests(visitor);
  const errors: string[] = [];
  for (const p of [visitor, page]) p.on('pageerror', (err) => errors.push(err.message));
  expect((await visitor.request.get('/api/admin/gallery')).status()).toBe(401);
  await page.goto('/admin/login');
  await page.fill('#username', E2E_ADMIN_USER!);
  await page.fill('#password', E2E_ADMIN_PASSWORD!);
  await page.getByRole('button', { name: 'Login' }).click();
  await page.locator('.admin-page-title h1', { hasText: 'Dashboard' }).waitFor();

  const rows = page.locator('table tbody tr', { has: page.getByRole('button', { name: 'Edit' }) });
  const row = (caption: string) => rows.filter({ hasText: caption });
  const dialog = page.locator('.modal');
  const save = async () => {
    await dialog.getByRole('button', { name: 'Save photo' }).click();
    await expect(dialog).toHaveCount(0);
  };
  const remove = async () => {
    const before = await rows.count();
    await rows.first().getByRole('button', { name: /^Delete/ }).click();
    await page.locator('.swal2-confirm').click();
    await expect(rows).toHaveCount(before - 1);
  };
  const existing = (await (await page.request.get('/api/admin/gallery')).json()).data as { captionEn: string }[];
  test.skip(existing.some((p) => !p.captionEn.startsWith('E2E ')), 'This site has its own gallery photos');

  await page.goto('/admin/gallery');
  await expect(page.getByRole('button', { name: 'Add photo' })).toBeEnabled();
  while (await rows.count()) await remove(); // left over from a run that failed
  await expect(page.getByText(/No photos yet/)).toBeVisible();

  const add = async (caption: string, position: number, published: boolean) => {
    await page.getByRole('button', { name: 'Add photo' }).click();
    await dialog.getByLabel('Photo *').setInputFiles('public/images/SanYod.jpg');
    await dialog.getByLabel('English caption').fill(caption);
    await dialog.getByLabel('Position').fill(String(position));
    await dialog.getByLabel(/^Published/).setChecked(published);
    await save();
    await expect(row(caption)).toHaveCount(1);
  };
  // Without a photo or caption, the form says what is missing.
  await page.getByRole('button', { name: 'Add photo' }).click();
  await dialog.getByRole('button', { name: 'Save photo' }).click();
  await expect(dialog.locator('.invalid-feedback')).toHaveText('Add a caption in Hindi or English.');
  await dialog.getByLabel('English caption').fill('E2E none');
  await dialog.getByRole('button', { name: 'Save photo' }).click();
  await expect(dialog.locator('.invalid-feedback')).toHaveText('Please choose a photo.');
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  // One published photo: a still picture, no slideshow buttons, and nothing about the hidden one.
  await add('E2E First', 2, true);
  await add('E2E Second', 1, false);
  await expect(rows).toContainText(['E2E Second', 'E2E First']);
  const gallery = visitor.locator('.home-gallery');
  const caption = gallery.locator('figcaption');
  await visitor.goto('/en');
  await expect(caption).toHaveText('E2E First');
  await expect(gallery.locator('button')).toHaveCount(0);
  expect((await (await visitor.request.get('/api/gallery')).json()).data).toHaveLength(1);

  await row('E2E Second').getByRole('button', { name: 'Edit' }).click();
  await dialog.getByLabel('Hindi caption').fill('दूसरा चित्र');
  await dialog.getByLabel('Photo', { exact: true }).setInputFiles('public/images/web1.jpg');
  await dialog.getByLabel(/^Published/).check();
  await save();
  await expect(row('E2E Second')).toContainText('Published');

  // Two photos: they change by themselves, and stop once the visitor uses the buttons.
  await visitor.reload();
  await expect(caption).toHaveText('E2E Second');
  await gallery.scrollIntoViewIfNeeded();
  await expect(gallery.locator('.gallery-slide[aria-hidden=false] .gallery-photo')).toHaveJSProperty('complete', true);
  await expect(caption).toHaveText('E2E First', { timeout: 11_000 });
  await gallery.getByRole('button', { name: 'Previous photo' }).click();
  await expect(caption).toHaveText('E2E Second');
  await expect(gallery.getByRole('button', { name: 'Play slideshow' })).toBeVisible();
  await visitor.emulateMedia({ reducedMotion: 'reduce' });
  await visitor.goto('/hi'); // the plain address keeps the language used last
  await expect(caption).toHaveText('दूसरा चित्र');
  await expect(gallery.getByRole('button', { name: 'स्लाइड शो चलाएँ' })).toBeVisible();
  await gallery.getByRole('button', { name: 'अगला चित्र' }).press('ArrowRight');
  await expect(caption).toHaveText('E2E First');

  await remove();
  await remove();
  await visitor.goto('/en');
  await expect(visitor.locator('#choose-subject')).toBeVisible();
  expect((await (await visitor.request.get('/api/gallery')).json()).data).toEqual([]);
  await expect(gallery).toHaveCount(0);
  expect(errors).toEqual([]);
  await visitor.close();
});

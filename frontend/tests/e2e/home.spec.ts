import { expect } from '@playwright/test';
import { test } from './helpers';

test.use({ storageState: { cookies: [], origins: [] } });

test('the introduction is opt-in and the language switch preserves the homepage', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('h1')).toContainText('भारतीय दर्शन');
  await expect(page.locator('.sunrise-lotus')).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.home-actions a').first()).toHaveAttribute('href', '/courses');
  await page.locator('.lang-switch a', { hasText: 'English' }).click();
  await expect(page.locator('h1')).toContainText('Indian philosophy');
  await expect(page.locator('.home-actions a').first()).toHaveAttribute('href', '/en/courses');
  await page.locator('.watch-link').press('Enter');
  await expect(page).toHaveURL(/\/en#introduction$/);
  await expect(page.locator('#introduction')).toBeInViewport();
  await expect(page.locator('#introduction iframe')).toHaveCount(0);
  await expect(page.locator('#introduction video')).toHaveAttribute('preload', 'none');
  await page.route('https://www.youtube.com/embed/**', (route) => route.fulfill({ body: '' }));
  await page.locator('.yt-facade').click();
  await expect(page.locator('#introduction iframe')).toHaveAttribute('src', /youtube\.com\/embed\//);
});

test('the homepage combines course lists and shows only eligible certificates', async ({ page }) => {
  const course = (id: string, hasCertificate = false) => ({
    id, title: id, slug: id, image: '/images/SanYod.jpg', type: 'video', description: '',
    price: 5000, originalPrice: 5000, discountPercent: 0, videoCount: 3, hasCertificate,
  });
  const data = {
    newArrivals: [course('one'), course('two', true)],
    popular: [course('two', true), course('three'), course('four')],
  };
  await page.route('**/api/courses?home=1', (route) => route.fulfill({ json: { data } }));
  await page.route('**/api/topics/darshan', (route) => route.fulfill({ json: { data: [{ title: 'Example', slug: 'example' }] } }));
  await page.goto('/en');
  await expect(page.locator('.subject-links a[href="/en/darshan"]')).toBeVisible();
  await expect(page.locator('.subject-title')).toHaveText(['one', 'two', 'three']);
  await expect(page.locator('main article', { hasText: 'Certificate' })).toHaveCount(1);
  await expect(page.locator('main article').nth(1)).toContainText('Certificate');
  await expect(page.locator('.sunrise-lotus')).toHaveCSS('animation-duration', '2.4s');
});

test('a returning student can navigate with no courses or Darshan topics published', async ({ page }) => {
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { data: { user: { id: '1', name: 'Student' } } } }));
  await page.route('**/api/topics/darshan', (route) => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/courses?home=1', (route) => route.fulfill({ json: { data: { newArrivals: [], popular: [] } } }));
  await page.goto('/en');
  await expect(page.locator('.home-copy a[href="/en/my-courses"]')).toBeVisible();
  await expect(page.locator('.subject-links a')).toHaveCount(3);
  await expect(page.locator('.subject-links a[href="/en/darshan"]')).toHaveCount(0);
  await expect(page.locator('.subject-title')).toHaveCount(0);
  await expect(page.locator('.home-heading a')).toHaveAttribute('href', '/en/courses');
});

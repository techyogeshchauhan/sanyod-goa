import { expect, type Page } from '@playwright/test';
import type { TopicDetail, TopicSummary } from '../../../backend/src/shared/types/content';
import { test } from './helpers';

// Darshan pages with whatever topics are published in this database (npm run seed:topics, then publish).

async function topics(page: Page): Promise<TopicSummary[]> {
  const res = await page.request.get('/api/topics/darshan');
  // Without the ones the admin tests create and delete at the same time.
  return ((await res.json()) as { data: TopicSummary[] }).data.filter((t) => !t.slug.startsWith('e2e-'));
}

test('the Darshan page lists every topic, and each opens without errors', async ({ page }) => {
  const list = await topics(page);
  test.skip(!list.length, 'No published topics');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/hi/darshan');
  for (const t of list) await expect(page.locator(`main a[href$="/darshan/${t.slug}"]`).first()).toBeAttached();

  const parent = list.find((t) => list.some((c) => c.parentSlug === t.slug));
  test.skip(!parent, 'No topic with sub-topics');
  const child = list.find((c) => c.parentSlug === parent!.slug)!;
  await page.locator(`main a[href$="/darshan/${child.slug}"]`).first().click();
  await expect(page.locator('main h1')).toHaveText(child.i18n?.hi?.title ?? child.title);
  await expect(page.locator(`.crumbs a[href$="/darshan/${parent!.slug}"]`)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('linked lessons lead to their course and do not reveal the video', async ({ page }) => {
  const details = await Promise.all((await topics(page)).map(async (t) => (await (await page.request.get(`/api/topics/darshan/${t.slug}`)).json()) as { data: TopicDetail }));
  const found = details.find((d) => d.data.lessons.length)?.data;
  test.skip(!found, 'No topic with lessons');
  expect(JSON.stringify(found!.lessons)).not.toContain('youtubeId');
  await page.goto(`/darshan/${found!.topic.slug}`);
  await page.locator('.video-row').first().click();
  await expect(page).toHaveURL(new RegExp(`/courses/${found!.lessons[0]!.course.slug}$`));
});

test('an unknown topic shows the not-found page', async ({ page }) => {
  await page.goto('/darshan/no-such-topic');
  await expect(page.locator('h1')).toHaveText('Page not found');
  await page.goto('/health/doctors');
  await expect(page.locator('h1')).toHaveText('Page not found');
});

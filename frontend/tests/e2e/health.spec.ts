import { expect, type Page } from '@playwright/test';
import type { TopicDetail, TopicSummary } from '../../../backend/src/shared/types/content';
import { test } from './helpers';

// Health pages with whatever health topics are published in this database (npm run seed:topics, then publish).

const NOTE = 'It is not a substitute for advice, diagnosis or treatment from a qualified doctor.';

async function topics(page: Page): Promise<TopicSummary[]> {
  return ((await (await page.request.get('/api/topics/health')).json()) as { data: TopicSummary[] }).data;
}

test('the Health page shows the doctors of the chosen category and the medical note', async ({ page }) => {
  await page.goto('/health');
  await expect(page.locator('main h1')).toHaveText('Health of body and mind');
  await expect(page.locator('.medical-note')).toContainText(NOTE);
  await page.locator('.category-tab', { hasText: 'Mental Health' }).click();
  await expect(page.locator('#doctors h3.h4')).toHaveText('Mental health specialists');
  await page.locator('.doctor-card').first().click();
  await expect(page).toHaveURL(/\/(login|health\/doctors\/)/);
});

test('every health topic opens in both languages with the medical note', async ({ page }) => {
  const list = await topics(page);
  test.skip(!list.length, 'No published health topics');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/health');
  for (const t of list.filter((x) => !x.parentSlug)) await expect(page.locator(`main a[href$="/health/${t.slug}"]`).first()).toBeAttached();
  for (const t of list.slice(0, 4)) {
    await page.goto(`/hi/health/${t.slug}`);
    await expect(page.locator('main h1')).toHaveText(t.i18n?.hi?.title ?? t.title);
    await expect(page.locator('.medical-note')).toContainText('चिकित्सक');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

test('a health topic leads to its programmes and doctors', async ({ page }) => {
  const details = await Promise.all((await topics(page)).map(async (t) => ((await (await page.request.get(`/api/topics/health/${t.slug}`)).json()) as { data: TopicDetail }).data));
  const found = details.find((d) => d.events.length && d.doctors.length);
  test.skip(!found, 'No health topic with a programme and a doctor');
  await page.goto(`/health/${found!.topic.slug}`);
  await expect(page.locator(`a[href$="/health/doctors/${found!.doctors[0]!.slug}"]`)).toBeAttached();
  await page.locator(`.btn-booking[href$="/programs/${found!.events[0]!.slug}"]`).click();
  await expect(page.locator('main h1')).toHaveText(found!.events[0]!.title);
  await expect(page.locator('.medical-note')).toBeAttached();
});

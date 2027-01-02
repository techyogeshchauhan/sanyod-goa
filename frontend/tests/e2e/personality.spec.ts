import { expect, type Page } from '@playwright/test';
import type { Nature, RecommendedCourse } from '../../../backend/src/shared/types/course';
import { test } from './helpers';

// The personality test, from the poster to the courses. Which courses fit is chosen in the admin panel; these
// tests take whatever is chosen in this database (npm run seed:recommendations).

const QUESTIONS = 21;
const ORDER = { physical: ['vata', 'pitta', 'kapha'], emotions: ['sattva', 'rajas', 'tamas'] } as const;
const HINDI = /[\u0900-\u097F]/;

const option = (page: Page, nature: Nature) => page.locator('.option-item', { has: page.locator(`input[value="${nature}"]`) });
const counter = (page: Page) => page.locator('.question-counter');
const next = (page: Page) => page.locator('.question-nav button[type=submit]');
const resultName = (page: Page) => page.locator('#resultName');

/** Answers the questions from the current one on by tapping; the last one is finished with the button. */
async function answer(page: Page, natures: Nature[]) {
  for (const [i, nature] of natures.entries()) {
    // Watched inside the page: expect() would look only twice a second, 21 times per test.
    await page.waitForFunction((n) => document.querySelector('.question-counter')?.textContent?.match(/\d+/)?.[0] === String(n), QUESTIONS - natures.length + i + 1);
    await option(page, nature).click();
  }
  await next(page).click();
}
/** 21 answers, for example most(['rajas', 15], ['tamas', 6]). */
const most = (...parts: [Nature, number][]) => parts.flatMap(([nature, times]) => Array.from({ length: times }, () => nature));
const start = (page: Page) => page.locator('.poster-start button').click();

/** What the page must show for a result, straight from the API. */
async function chosenFor(page: Page, natures: Nature[], lang: 'hi' | 'en', withLessons = true) {
  const all = ((await (await page.request.get('/api/courses?recommended=1')).json()) as { data: RecommendedCourse[] }).data;
  const title = (x: { title: string; i18n?: { hi?: { title?: string }; en?: { title?: string } } }) => x.i18n?.[lang]?.title ?? x.title;
  const fits = (x: { recommendedFor: Nature[] }) => x.recommendedFor.some((n) => natures.includes(n));
  const lessons = all.flatMap((r) => r.lessons.filter(fits).map((l) => ({ title: title(l as never), slug: r.course.slug })));
  const courses = all.filter((r) => fits(r) || r.lessons.some(fits)).map((r) => r.course.slug);
  return { courses: courses.sort(), lessons: withLessons ? lessons : [] };
}
async function shownCourses(page: Page) {
  const links = await page.locator('.quiz-courses a.btn-primary').evaluateAll((as) => as.map((a) => a.getAttribute('href')!.split('/').pop()!));
  const lessons = await page.locator('.quiz-courses a.video-row').evaluateAll((as) => as.map((a) => ({ title: a.querySelector('.title')!.textContent!.trim(), slug: a.getAttribute('href')!.split('/').pop()! })));
  return { courses: links.sort(), lessons };
}
const byTitle = (a: { title: string }, b: { title: string }) => (a.title < b.title ? -1 : 1);

async function expectPicturesLoaded(page: Page, selector: string, count: number) {
  const pictures = page.locator(selector);
  await expect(pictures).toHaveCount(count);
  for (const img of await pictures.all()) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 100)).toBe(true);
  }
}
const noSidewaysScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

let errors: string[];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => expect(errors).toEqual([]));

test('Physical Test in English: poster, questions, result and the courses chosen for it', async ({ page }) => {
  await page.goto('/en/personality-test');
  await expectPicturesLoaded(page, '.hero-niches img', 3);
  await expectPicturesLoaded(page, '.nature-card img', 3);
  await expect(page.locator('.nature-card h3')).toContainText(['Vata', 'Pitta', 'Kapha']);
  expect(await page.locator('.quiz-panel').innerText()).not.toMatch(HINDI);
  await noSidewaysScroll(page);

  await start(page);
  await answer(page, most(['pitta', 12], ['vata', 5], ['kapha', 4]));
  await expect(resultName(page)).toContainText('Pitta');
  await expect(page.locator('.shares li')).toContainText([/24%.*5 of 21/s, /57%.*12 of 21/s, /19%.*4 of 21/s]);
  await expect(page.locator('.advice')).toHaveCount(1);
  await expect(page.locator('.medical-note')).toBeVisible();

  const expected = await chosenFor(page, ['pitta'], 'en');
  test.skip(!expected.courses.length, 'No course is recommended for Pitta');
  await expect(page.locator('.quiz-courses a.btn-primary')).toHaveCount(expected.courses.length);
  const shown = await shownCourses(page);
  expect(shown.courses).toEqual(expected.courses);
  expect(shown.lessons.sort(byTitle)).toEqual(expected.lessons.sort(byTitle));
  await noSidewaysScroll(page);
  await page.locator('.quiz-courses a.btn-primary').first().click();
  await expect(page).toHaveURL(new RegExp(`/courses/(${expected.courses.join('|')})$`));
  await expect(page.locator('main h1')).toBeVisible();
});

test('Emotional Test in Hindi: the poster, the result and the courses are in Hindi', async ({ page }) => {
  await page.goto('/hi/personality-test?test=emotions');
  await expectPicturesLoaded(page, '.nature-card img', 3);
  await expect(page.locator('.nature-card h3')).toContainText(['सत्व', 'रजो', 'तमो']);
  for (const text of await page.locator('.nature-card dt, .nature-card dd').allInnerTexts()) expect(text).toMatch(HINDI);

  await start(page);
  await answer(page, most(['rajas', 13], ['tamas', 4], ['sattva', 4]));
  await expect(resultName(page)).toContainText('रज-प्रधान');
  await expect(page.locator('.medical-note')).toHaveCount(0);

  const expected = await chosenFor(page, ['rajas'], 'hi');
  test.skip(!expected.lessons.length, 'No lesson is recommended for Rajas');
  await expect(page.locator('.quiz-courses a.video-row')).toHaveCount(expected.lessons.length);
  const shown = await shownCourses(page);
  expect(shown.courses).toEqual(expected.courses);
  expect(shown.lessons.sort(byTitle)).toEqual(expected.lessons.sort(byTitle));
  await noSidewaysScroll(page);
  await page.locator('.quiz-courses a.video-row').first().click();
  await expect(page).toHaveURL(new RegExp(`/courses/${shown.lessons[0]!.slug}$`));
});

test('the poster of the Emotional Test is in English on the English page', async ({ page }) => {
  await page.goto('/en/personality-test?test=emotions');
  await expect(page.locator('.nature-card h3')).toContainText(['Sattva Guna', 'Rajo Guna', 'Tamo Guna']);
  await expectPicturesLoaded(page, '.nature-card img', 3);
  expect(await page.locator('.quiz-panel').innerText()).not.toMatch(HINDI);
});

test('works with the keyboard alone, and two equal natures both count', async ({ page }) => {
  await page.goto('/en/personality-test');
  await page.locator('.poster-start button').focus();
  await page.keyboard.press('Enter');
  for (let i = 0; i < QUESTIONS; i++) {
    await expect(counter(page)).toHaveText(`Question ${i + 1} of ${QUESTIONS}`);
    await expect(page.locator('input[name=answer]').first()).toBeFocused();
    // 9 × the first answer, 9 × the third, 3 × the second.
    await page.keyboard.press('Space');
    for (let down = i < 9 ? 0 : i < 18 ? 2 : 1; down > 0; down--) await page.keyboard.press('ArrowDown');
    if (i === 10) {
      // The arrow keys choose; they don't go on by themselves.
      await page.waitForTimeout(600);
      await expect(counter(page)).toHaveText(`Question 11 of ${QUESTIONS}`);
    }
    await page.keyboard.press('Enter');
  }
  await expect(resultName(page)).toBeFocused();
  await expect(resultName(page)).toContainText('Vata');
  await expect(resultName(page)).toContainText('Kapha');
  await expect(page.locator('.advice h3')).toHaveText([/Vata/, /Kapha/]);

  const expected = await chosenFor(page, ['vata', 'kapha'], 'en');
  await expect(page.locator('.quiz-courses a.video-row')).toHaveCount(expected.lessons.length);
  expect((await shownCourses(page)).lessons.sort(byTitle)).toEqual(expected.lessons.sort(byTitle));
});

test('no question can be skipped, and answers stay when looking at another test', async ({ page }) => {
  await page.goto('/en/personality-test');
  await start(page);
  await expect(next(page)).toBeDisabled();
  await option(page, 'kapha').click();
  await expect(counter(page)).toHaveText(`Question 2 of ${QUESTIONS}`);
  await expect(next(page)).toBeDisabled();
  await option(page, 'pitta').click();
  await expect(counter(page)).toHaveText(`Question 3 of ${QUESTIONS}`);
  await page.getByRole('button', { name: 'Previous' }).click();
  await expect(page.locator('input[value=pitta]')).toBeChecked();

  // Every test has an address, and the browser's Back button leads through them.
  await page.locator('.test-tabs a', { hasText: 'Emotional Test' }).click();
  await expect(page).toHaveURL(/\/personality-test\?test=emotions$/);
  await expect(page.locator('.nature-card h3').first()).toContainText('Sattva');
  await page.locator('.test-tabs a', { hasText: 'Karma Situation' }).click();
  await expect(page).toHaveURL(/\?test=karma$/);
  await expect(page.locator('#birthDate')).toBeVisible();
  await page.goBack();
  await page.goBack();
  await expect(page).toHaveURL(/\/personality-test$/);
  await expect(counter(page)).toHaveText(`Question 2 of ${QUESTIONS}`);
  await expect(page.locator('input[value=pitta]')).toBeChecked();

  // A look at the explanation, and back to the same question.
  await page.getByRole('button', { name: 'Show the explanation' }).click();
  await expect(page.locator('.nature-card')).toHaveCount(3);
  await page.locator('.poster-start button', { hasText: 'Continue with question 2' }).click();
  await expect(page.locator('input[value=pitta]')).toBeChecked();

  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(counter(page)).toHaveText(`Question 1 of ${QUESTIONS}`);
  await expect(page.locator('input:checked')).toHaveCount(0);
});

test('a balanced result shows courses without single lessons, and can be repeated', async ({ page }) => {
  await page.goto('/en/personality-test?test=emotions');
  await start(page);
  const sent: string[] = [];
  page.on('request', (r) => sent.push(`${r.method()} ${r.url()} ${r.postData() ?? ''}`));
  await answer(page, Array.from({ length: QUESTIONS }, (_, i) => ORDER.emotions[i % 3]!));
  await expect(page.locator('.shares li')).toContainText(['33%', '33%', '33%']);
  await expect(page.locator('.advice')).toHaveCount(1);
  const expected = await chosenFor(page, [...ORDER.emotions], 'en', false);
  await expect(page.locator('.quiz-courses a.btn-primary')).toHaveCount(expected.courses.length);
  expect(await shownCourses(page)).toEqual(expected);
  // The privacy policy promises it: answers and result stay in the browser.
  expect(sent.filter((r) => /sattva|rajas|tamas|balanced/i.test(r.replace(/\S+\.webp/g, '')))).toEqual([]);

  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(counter(page)).toHaveText(`Question 1 of ${QUESTIONS}`);
  await expect(page.locator('input:checked')).toHaveCount(0);
});

for (const [name, reply] of [
  ['there are no matching courses', { status: 200, json: { data: [] } }],
  ['the courses do not load', { status: 500, json: { error: { code: 'INTERNAL', message: 'x' } } }],
] as const) {
  test(`the result is complete when ${name}`, async ({ page }) => {
    await page.route('**/api/courses?recommended=1', (route) => route.fulfill(reply));
    await page.goto('/en/personality-test');
    await start(page);
    await answer(page, most(['vata', 21]));
    await expect(resultName(page)).toContainText('Vata');
    await expect(page.locator('.advice')).toHaveCount(1);
    await expect(page.locator('.quiz-courses .btn')).toHaveText(['Explore all courses']);
    await expect(page.locator('.quiz-courses .lead')).toHaveCount(0);
    await page.locator('.quiz-courses .btn').click();
    await expect(page).toHaveURL(/\/courses$/);
  });
}

test('Rashi and Nakshatra come from the birth details, which stay in the browser', async ({ page }) => {
  await page.goto('/en/personality-test?test=karma');
  await page.getByRole('button', { name: 'Show Rashi and Nakshatra' }).click();
  await expect(page.locator('#rashi')).toHaveCount(0); // the date is missing
  const sent: string[] = [];
  page.on('request', (r) => sent.push(r.url()));
  await page.fill('#birthDate', '1990-05-17');
  await page.fill('#birthTime', '06:30');
  await page.getByRole('button', { name: 'Show Rashi and Nakshatra' }).click();
  await expect(page.locator('#rashi')).toContainText('Makara');
  await expect(page.locator('#nakshatra')).toContainText('Shravana Pada 4');
  // The same clock time in New York is another moment.
  await page.selectOption('#birthZone', 'America/New_York');
  await expect(page.locator('#rashi')).toHaveCount(0);
  await page.getByRole('button', { name: 'Show Rashi and Nakshatra' }).click();
  await expect(page.locator('#nakshatra')).toContainText('Dhanishta');
  expect(sent.filter((u) => u.includes('/api/'))).toEqual([]);
  await noSidewaysScroll(page);

  await page.goto('/hi/personality-test?test=karma');
  await page.fill('#birthDate', '1990-05-17');
  await page.fill('#birthTime', '06:30');
  await page.locator('.birth-star button[type=submit]').click();
  await expect(page.locator('#rashi')).toContainText('मकर');
  await expect(page.locator('#nakshatra')).toContainText('श्रवण');
});

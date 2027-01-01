import { expect, test, type Page, type Route } from '@playwright/test';
import type { HomeVideos, VideoDetail, VideoLibrary, VideoSummary } from '@shared/types/video';
import { useFakeYouTube } from './youtube';

// Maharaj Ji's videos: the ring on the home page with its player, and the Shorts with theirs. YouTube's player is a stand-in (youtube.ts).

const video = (n: number, over: Partial<VideoSummary> = {}): VideoSummary => ({
  id: `video-id-${String(n).padStart(2, '0')}`,
  kind: 'video',
  title: `Talk ${n}`,
  subject: 'life',
  part: null,
  durationSec: 100,
  publishedAt: '2026-06-01T00:00:00.000Z',
  hd: true,
  ...over,
});
const RING = Array.from({ length: 9 }, (_, i) => video(i + 1));
/** Eight verses of the Gita and four other messages. The home page shows some of them. */
const SHORTS = Array.from({ length: 12 }, (_, i) => video(i + 21, { kind: 'short', title: `Short ${i + 1}`, subject: i < 8 ? 'gita' : 'life', part: i < 8 ? i + 1 : null }));
/** Five classes of a series, the newest first as the API sends them. */
const CLASSES = [5, 4, 3, 2, 1].map((n) => video(50 + n, { title: `Class ${n}`, subject: 'sankhya', part: n, publishedAt: `2026-05-0${n}T00:00:00.000Z` }));
const HOME_SHORTS = [...SHORTS.slice(0, 4), ...SHORTS.slice(8)];

/** The home page at the ring, which stands still unless `turning`; with `away`, still at its top. */
async function home(page: Page, { ring = RING, turning = false, away = false, ...youtube }: { ring?: VideoSummary[]; turning?: boolean; away?: boolean; unavailable?: string[]; blocked?: boolean } = {}) {
  const asked = await useFakeYouTube(page, youtube);
  await page.route('**/api/videos?home=1', (route) => route.fulfill({ json: { data: { ring, shorts: HOME_SHORTS } satisfies HomeVideos } }));
  await page.route(/\/api\/videos\/[\w-]+$/, (route) => {
    const at = ring.findIndex((v) => route.request().url().endsWith(v.id));
    return route.fulfill({ json: { data: { ...ring[at]!, description: 'About this talk', next: [...ring.slice(at + 1), ...ring.slice(0, at)].slice(0, 8) } satisfies VideoDetail } });
  });
  await page.route(/\/api\/videos$/, (route) => route.fulfill({ json: { data: { videos: ring, shorts: SHORTS } satisfies VideoLibrary } }));
  await page.goto('/');
  if (!turning) await page.locator('.ring-button.is-pause').dispatchEvent('click');
  if (!away) await page.locator('.ring-stage').scrollIntoViewIfNeeded();
  return asked;
}
const front = (page: Page) => page.locator('.ring-card.is-front');
const title = (page: Page) => page.locator('.ring-caption h3');
const player = (page: Page) => page.evaluate(() => window.fakeYouTube);
/** The frames of YouTube in the window of the long videos, or of the Shorts: which of all those made so far. */
const frames = (page: Page, room: '.player' | '.shorts-room') => page.locator(`${room} iframe`).evaluateAll((all) => all.map((f) => (f as HTMLElement).dataset.made));
const short = (page: Page, n: number) => page.locator('.shorts-rail').getByRole('button', { name: `Watch: Short ${n}`, exact: true });
async function shortPlays(page: Page, n: number) {
  await expect(page.locator('#short-title')).toHaveText(`Short ${n}`);
  await expect(page.locator('.shorts-room')).toHaveAttribute('data-status', 'playing');
  expect((await player(page)).id).toBe(SHORTS[n - 1]!.id);
}
const playing = (page: Page) => expect(page.locator('.player')).toHaveAttribute('data-status', 'playing');

test('the ring turns by arrows, dots and keys, and a click on any card plays it', async ({ page, isMobile }) => {
  await home(page);
  await expect(title(page)).toHaveText('Talk 1');
  await page.locator('.ring-button.is-next').click();
  await expect(title(page)).toHaveText('Talk 2');
  await expect(page.locator('.ring-dots [aria-current]')).toHaveAttribute('aria-label', 'Video 2: Talk 2');
  await page.locator('.ring-button.is-previous').click();
  await page.locator('.ring-button.is-previous').click();
  await expect(title(page)).toHaveText('Talk 9');
  await page.locator('.ring-dots button').nth(3).click();
  await expect(title(page)).toHaveText('Talk 4');
  await page.keyboard.press('ArrowRight');
  await expect(title(page)).toHaveText('Talk 5');
  // On a card the arrow keys take the focus along.
  await front(page).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(front(page)).toBeFocused();
  await expect(front(page)).toHaveAttribute('aria-label', 'Watch: Talk 4');
  if (isMobile) return;
  // The card on the right, at its visible edge.
  await page.waitForTimeout(1500);
  const side = (await page.getByRole('button', { name: 'Watch: Talk 5' }).boundingBox())!;
  await page.mouse.click(side.x + side.width - 30, side.y + side.height / 2);
  await expect(page.locator('#player-title')).toHaveText('Talk 5');
  await playing(page);
  await page.goBack();
  await expect(title(page)).toHaveText('Talk 5');
});

test('the ring turns all the way round by itself, without a stop', async ({ page }) => {
  await page.clock.install();
  const ring = RING.slice(0, 5);
  await home(page, { ring, turning: true });
  await expect(page.locator('.ring')).toHaveClass(/is-live/);
  const seen = new Set<string>();
  const places = new Set<string>();
  // A card takes 4.6 s, all five about 23 s.
  for (let n = 0; n < 13; n++) {
    await page.clock.runFor(2000);
    const [name, place] = await page.evaluate(() => [document.querySelector('.ring-caption h3')!.textContent!, document.querySelector<HTMLElement>('.ring-card')!.style.transform] as const);
    seen.add(name);
    places.add(place);
  }
  expect([...seen].sort()).toEqual(ring.map((v) => v.title));
  expect(places.size).toBe(13);
});

test('the ring waits for the pointer and after manual use, and stops for the pause button', async ({ page, isMobile }) => {
  await page.clock.install();
  await home(page, { turning: true });
  await expect(page.locator('.ring')).toHaveClass(/is-live/);
  const place = () => page.locator('.ring-card').first().evaluate((card) => (card as HTMLElement).style.transform);
  /** Whether the title changes within so many seconds. */
  const turnsIn = async (seconds: number) => {
    const before = await title(page).textContent();
    for (let i = 0; i < seconds; i++) {
      await page.clock.runFor(1000);
      if ((await title(page).textContent()) !== before) return true;
    }
    return false;
  };
  expect(await turnsIn(8)).toBe(true);
  if (!isMobile) {
    const stage = (await page.locator('.ring-stage').boundingBox())!;
    await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height * 0.66);
    await page.mouse.move(stage.x + stage.width / 2 + 5, stage.y + stage.height * 0.66);
    expect(await turnsIn(4)).toBe(false);
    // A pointer that was only left there does not hold it for ever.
    expect(await turnsIn(8)).toBe(true);
  }
  await page.locator('.ring-button.is-next').dispatchEvent('click');
  expect(await turnsIn(5)).toBe(false);
  expect(await turnsIn(8)).toBe(true);
  await page.locator('.ring-button.is-pause').dispatchEvent('click');
  await expect(page.locator('.ring-button.is-pause')).toHaveAttribute('aria-label', 'Start turning');
  await page.clock.runFor(6000);
  const rest = await place();
  await page.clock.runFor(15_000);
  expect(await place()).toBe(rest);
  await page.locator('.ring-button.is-pause').dispatchEvent('click');
  expect(await turnsIn(8)).toBe(true);
});

test('a drag turns the ring and does not open a video', async ({ page }) => {
  await home(page);
  await page.waitForTimeout(2500);
  const box = (await front(page).boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.8, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.2, y, { steps: 12 });
  await page.mouse.up();
  await expect(title(page)).not.toHaveText('Talk 1');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  // The next press is meant.
  await front(page).press('Enter');
  await expect(page.locator('dialog[open]')).toHaveCount(1);
});

test('a video plays on the site, only after a click, and Back closes it', async ({ page }) => {
  await home(page);
  const [address, scrolled] = [page.url(), await page.evaluate(() => window.scrollY)];
  await front(page).press('Enter');
  await playing(page);
  await expect(page.locator('#player-title')).toHaveText('Talk 1');
  // The description on YouTube is in Hindi: English visitors read about the subject.
  await expect(page.locator('.player-text')).toContainText('everyday life');
  expect(await player(page)).toMatchObject({ played: ['video-id-01'], playing: 1 });
  expect(page.url()).toBe(address);
  await page.goBack();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect((await player(page)).playing).toBe(0);
  expect(page.url()).toBe(address);
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - scrolled)).toBeLessThan(3);
  await expect(front(page)).toBeFocused();
  expect(page.context().pages()).toHaveLength(1);
});

test('our own controls drive the player', async ({ page, isMobile }) => {
  await home(page);
  await front(page).press('Enter');
  await playing(page);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'paused');
  const before = (await player(page)).time;
  await page.getByRole('button', { name: '10 seconds forward' }).click();
  expect((await player(page)).time).toBeCloseTo(before + 10, 0);
  await page.locator('.player .player-seek').fill('60');
  await expect(page.locator('.player .player-time')).toContainText('1:00 / 1:40');
  await page.getByRole('button', { name: '10 seconds back' }).click();
  await expect(page.locator('.player .player-time')).toContainText('0:50');
  await page.getByRole('button', { name: 'Mute', exact: true }).click();
  expect((await player(page)).muted).toBe(true);
  await page.getByLabel('Speed').selectOption('1.5');
  expect((await player(page)).rate).toBe(1.5);
  // Nothing may be cut off on a small screen.
  for (const button of await page.locator('.player .player-buttons > *').all()) {
    const box = (await button.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
  if (isMobile) return;
  await page.locator('dialog[open]').focus();
  await page.keyboard.press('Space');
  await playing(page);
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await player(page)).time).toBeGreaterThan(59);
  await page.keyboard.press('m');
  expect((await player(page)).muted).toBe(false);
  await page.keyboard.press('f');
  await expect(page.locator('.player')).toHaveClass(/is-filled/);
  await page.keyboard.press('f');
  await expect(page.locator('.player')).not.toHaveClass(/is-filled/);
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
});

test('the next video plays in the same player, and one Back still closes it', async ({ page }) => {
  await home(page);
  const address = page.url();
  await front(page).press('Enter');
  await playing(page);
  const made = await frames(page, '.player');
  await page.getByRole('button', { name: 'Mute', exact: true }).click();
  await page.evaluate(() => {
    const el = document.querySelector('.player')!;
    const seen = ((window as unknown as { seen: string[] }).seen = [] as string[]);
    new MutationObserver(() => seen.push(el.getAttribute('data-status')!)).observe(el, { attributeFilter: ['data-status'] });
  });
  await page.locator('.player-list li button').first().click();
  await expect(page.locator('#player-title')).toHaveText('Talk 2');
  await playing(page);
  // On the way it must not look paused.
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(['loading', 'playing']);
  expect(await player(page)).toMatchObject({ playing: 1, id: 'video-id-02', muted: true });
  expect(await frames(page, '.player')).toEqual(made);
  await expect(page.getByRole('button', { name: 'Unmute' })).toBeVisible();
  // At the end: our own card, not YouTube's suggestions.
  await page.locator('.player .player-seek').fill('99');
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'ended');
  await expect(page.locator('.player .player-host')).toBeHidden();
  await expect(page.locator('.player-end h3')).toHaveText('Talk 3');
  await page.locator('.player-go').click();
  await expect(page.locator('#player-title')).toHaveText('Talk 3');
  await playing(page);
  await page.goBack();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect(page.url()).toBe(address);
});

test('previous and next follow the ring, and the way back what was watched', async ({ page }) => {
  await home(page);
  await front(page).press('Enter');
  await playing(page);
  const [previous, next] = [page.locator('.player-steps button').first(), page.locator('.player-steps button').last()];
  const heading = page.locator('#player-title');
  await expect(previous).toHaveAccessibleName('Previous video: Talk 9');
  await next.click();
  await expect(heading).toHaveText('Talk 2');
  await page.locator('.player-list button', { hasText: 'Talk 6' }).click();
  await expect(heading).toHaveText('Talk 6');
  await expect(next).toHaveAccessibleName('Next video: Talk 7');
  await previous.click();
  await expect(heading).toHaveText('Talk 2');
  await previous.click();
  await expect(heading).toHaveText('Talk 1');
  await previous.click();
  await expect(heading).toHaveText('Talk 9');
  await playing(page);
  expect(await player(page)).toMatchObject({ playing: 1, id: 'video-id-09' });
});

test('the window has no empty part and nothing that sticks out', async ({ page }) => {
  await home(page);
  for (const [width, height] of [[1905, 940], [1366, 650], [1024, 768], [768, 1024], [844, 390], [390, 844], [320, 640]] as const) {
    await page.setViewportSize({ width, height });
    await front(page).press('Enter');
    await playing(page);
    await page.waitForTimeout(600);
    const found = await page.evaluate(() => {
      const box = (name: string) => document.querySelector(name)!.getBoundingClientRect();
      const [dialog, top, side, info, list, screen, bar] = ['dialog[open]', '.player-top', '.player-side', '.player-info', '.player-list', '.player-screen', '.player .player-bar'].map(box) as [DOMRect, DOMRect, DOMRect, DOMRect, DOMRect, DOMRect, DOMRect];
      const gaps = !side.width
        ? // A squarer screen: the list beside the video, the texts below.
          [info.top - bar.bottom, dialog.bottom - info.bottom, list.left - top.right, dialog.right - list.right]
        : side.left > top.left + 10
          ? // The video with its controls is as high as the window, and everything else stands beside it.
            [dialog.bottom - bar.bottom, side.left - top.right, dialog.right - side.right]
          : [side.top - bar.bottom];
      return {
        gap: Math.round(Math.max(...gaps)),
        video: [screen.width, screen.height],
        out: [...document.querySelectorAll('dialog[open] :is(button, select, h2)')].filter((e) => e.getBoundingClientRect().right > dialog.right + 1).length,
        share: (dialog.width * dialog.height) / (innerWidth * innerHeight),
        fits: dialog.top >= 0 && dialog.bottom <= innerHeight + 1,
      };
    });
    expect(found.gap, `${width}`).toBeLessThanOrEqual(2);
    expect(found.out, `${width}`).toBe(0);
    expect(Math.min(...found.video), `${width}`).toBeGreaterThanOrEqual(200);
    expect(found.share, `${width}`).toBeGreaterThan(0.7);
    expect(found.fits, `${width}`).toBe(true);
    await page.goBack();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
  }
});

test('a deleted video says so and offers the next one', async ({ page }) => {
  await home(page, { unavailable: ['video-id-01'] });
  await front(page).press('Enter');
  await expect(page.locator('.player-end')).toContainText('no longer available');
  await page.locator('.player-go').click();
  await playing(page);
  await expect(page.locator('#player-title')).toHaveText('Talk 2');
});

test('when the player cannot be loaded the page stays and says so', async ({ page }) => {
  await page.route(/PlayerDialog|ShortsViewer/, (route) => route.abort());
  await home(page);
  for (const card of [front(page), short(page, 1)]) {
    await card.press('Enter');
    await expect(page.locator('dialog[open]')).toContainText('did not play');
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
  }
  await expect(page.locator('#satsang-title')).toBeVisible();
});

test('the row of Shorts scrolls by its arrows to the last one', async ({ page }) => {
  await home(page);
  const [back, more] = [page.getByRole('button', { name: 'Earlier messages' }), page.getByRole('button', { name: 'More messages' })];
  await expect(page.locator('.shorts-rail li')).toHaveCount(8);
  await expect(short(page, 1)).toContainText('Verse 1');
  await expect(back).toBeDisabled();
  for (let n = 0; n < 8 && (await more.isEnabled()); n++) {
    await more.click();
    await page.waitForTimeout(700);
  }
  await expect(more).toBeDisabled();
  await expect(short(page, 12)).toBeInViewport({ ratio: 0.9 });
  await expect(back).toBeEnabled();
});

test('a Short plays on the site, goes on by button, keys and by itself, and Back closes it', async ({ page }) => {
  await home(page);
  const address = page.url();
  await short(page, 4).click();
  await shortPlays(page, 4);
  const made = await frames(page, '.shorts-room');
  await expect(page.locator('.short-verse')).toHaveText('Verse 4');
  // The home page does not show verse 5: the viewer knows the whole series.
  await page.locator('.shorts-steps button').last().click();
  await shortPlays(page, 5);
  await page.keyboard.press('ArrowDown');
  await shortPlays(page, 6);
  await page.keyboard.press('ArrowUp');
  await shortPlays(page, 5);
  await page.locator('.shorts-room .player-seek').fill('99');
  await shortPlays(page, 6);
  expect(await frames(page, '.shorts-room')).toEqual(made);
  expect(page.url()).toBe(address);
  await page.goBack();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect((await player(page)).playing).toBe(0);
  await expect(short(page, 4)).toBeFocused();
  // The long videos still have their own window.
  await front(page).press('Enter');
  await playing(page);
  await expect(page.locator('dialog[open]')).toHaveCount(1);
});

test('the Shorts go round, and a deleted one says so', async ({ page }) => {
  await home(page, { unavailable: ['video-id-32'] });
  await short(page, 1).press('Enter');
  await shortPlays(page, 1);
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('#short-title')).toHaveText('Short 12');
  await expect(page.locator('.shorts-message')).toContainText('no longer available');
  await expect(page.locator('.shorts-room .player-host')).toBeHidden();
  await page.keyboard.press('ArrowDown');
  await shortPlays(page, 1);
});

test('the Shorts change by a swipe beside the video and by the wheel, one at a time', async ({ page, isMobile }) => {
  await home(page);
  await short(page, 1).press('Enter');
  await shortPlays(page, 1);
  // The window still grows out of the card. A swipe that starts on the video belongs to YouTube.
  await page.locator('dialog[open]').evaluate((dialog) => Promise.all(dialog.getAnimations().map((a) => a.finished)));
  const text = (await page.locator('.shorts-text').boundingBox())!;
  const swipe = async (way: number) => {
    const [x, y] = [text.x + 40, text.y + 30];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + way, { steps: 5 });
    await page.waitForTimeout(300);
    await page.mouse.up();
  };
  await swipe(-120);
  await shortPlays(page, 2);
  // Too short: it goes back to its place.
  await swipe(-30);
  await page.waitForTimeout(600);
  await shortPlays(page, 2);
  expect(await page.locator('.shorts-room .player-host').evaluate((host) => new DOMMatrix(getComputedStyle(host).transform).f)).toBe(0);
  await swipe(120);
  await shortPlays(page, 1);
  if (isMobile) return;
  // One push of the wheel sends many events. From inside the page, because on a busy computer the mouse of the test is too slow for one push.
  await page.locator('.shorts-room').evaluate((room) => {
    for (let n = 0; n < 5; n++) room.dispatchEvent(new WheelEvent('wheel', { deltaY: 60, bubbles: true }));
  });
  await shortPlays(page, 2);
  await page.waitForTimeout(800);
  await page.mouse.wheel(0, -60);
  await shortPlays(page, 1);
});

test('the window of the Shorts fits every screen', async ({ page }) => {
  await home(page);
  for (const [width, height] of [[1905, 940], [1366, 650], [1024, 768], [768, 1024], [844, 390], [390, 844], [320, 640]] as const) {
    await page.setViewportSize({ width, height });
    await short(page, 2).press('Enter');
    await shortPlays(page, 2);
    await page.waitForTimeout(600);
    const found = await page.evaluate(() => {
      const box = (name: string) => document.querySelector(name)!.getBoundingClientRect();
      const [host, text, bar, steps] = ['.shorts-room .player-host', '.shorts-text', '.shorts-bar', '.shorts-steps'].map(box) as [DOMRect, DOMRect, DOMRect, DOMRect];
      const meets = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      return {
        video: [host.width, host.height] as const,
        covered: [text, bar, steps, box('.shorts-viewer .player-close')].filter((b) => meets(host, b)).length,
        out: [host, text, bar, steps].filter((b) => b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1).length,
      };
    });
    expect(found.out, `${width}`).toBe(0);
    expect(found.covered, `${width}`).toBe(0);
    expect(Math.min(...found.video), `${width}`).toBeGreaterThanOrEqual(200);
    expect(found.video[1], `${width}`).toBeGreaterThan(height * 0.52);
    expect(found.video[1] / found.video[0], `${width}`).toBeGreaterThan(1.6);
    await page.goBack();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
  }
});

test("without YouTube's script a plain frame plays the video", async ({ page }) => {
  const asked = await home(page, { blocked: true });
  await expect.poll(() => asked.length).toBe(1);
  await expect(page.locator('dialog iframe')).toHaveCount(0);
  await front(page).press('Enter');
  await expect(page.locator('.player-plain')).toHaveAttribute('src', /youtube-nocookie\.com\/embed\/video-id-01/);
  await expect(page.locator('.player .player-bar')).toHaveCount(0);
  // Closed, it must not go on playing unseen.
  await page.goBack();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('.player-plain')).toHaveCount(0);
  await front(page).press('Enter');
  await expect(page.locator('.player-plain')).toHaveCount(1);
});

test('the player gets ready when the visitor comes near, but plays nothing before the click', async ({ page }) => {
  const asked = await home(page, { away: true });
  await page.waitForLoadState('load');
  await page.waitForTimeout(700);
  // Who does not scroll loads nothing.
  expect(asked).toEqual([]);
  await page.locator('.ring-stage').evaluate((stage) => stage.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect.poll(() => frames(page, '.player')).toHaveLength(1);
  const made = await frames(page, '.player');
  await page.waitForTimeout(500);
  expect(await player(page)).toMatchObject({ played: [], playing: 0 });
  await expect(page.locator('dialog[open]')).toHaveCount(0);

  await page.locator('.ring-button.is-next').click();
  await front(page).press('Enter');
  await playing(page);
  expect(await player(page)).toMatchObject({ played: ['video-id-02'], playing: 1 });
  await page.locator('.player .player-seek').fill('60');
  await page.goBack();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect.poll(async () => (await player(page)).id).toBe('');
  expect((await player(page)).playing).toBe(0);

  // The same video again, from its beginning, in the same player.
  await front(page).press('Enter');
  await playing(page);
  expect(await player(page)).toMatchObject({ played: ['video-id-02', 'video-id-02'], playing: 1 });
  expect((await player(page)).time).toBeLessThan(10);
  await expect(page.locator('.player .player-time')).toContainText('0:0');
  expect(await frames(page, '.player')).toEqual(made);
  await page.goBack();

  await page.locator('.shorts-rail').evaluate((rail) => rail.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect.poll(() => frames(page, '.shorts-room')).toHaveLength(1);
  expect(await player(page)).toMatchObject({ playing: 0 });
});

test('with data saving nothing loads before the click', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '4g' } }));
  const asked = await home(page);
  await page.waitForTimeout(700);
  expect(asked).toEqual([]);
  await front(page).press('Enter');
  await playing(page);
});

test('when the player could not get ready, the click tries again', async ({ page }) => {
  const asked = await home(page, { away: true });
  const offline = (route: Route) => route.abort();
  await page.route('https://www.youtube.com/iframe_api', offline);
  await page.locator('.ring-stage').evaluate((stage) => stage.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect.poll(() => asked.length).toBe(1);
  await page.waitForTimeout(300);
  await page.unroute('https://www.youtube.com/iframe_api', offline);
  await front(page).press('Enter');
  await playing(page);
});

test('without full screen (iPhone) the player fills the window', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false }));
  await home(page);
  await front(page).press('Enter');
  await playing(page);
  await page.getByRole('button', { name: 'Full screen' }).click();
  const box = (await page.locator('.player').boundingBox())!;
  const size = page.viewportSize()!;
  expect([box.x, box.y, Math.round(box.width), Math.round(box.height)]).toEqual([0, 0, size.width, size.height]);
  await page.getByRole('button', { name: 'Leave full screen' }).click();
  await expect(page.locator('.player')).not.toHaveClass(/is-filled/);
});

test('with reduced motion nothing turns or floats', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  // It starts paused, without the button.
  await home(page, { turning: true });
  await expect(front(page)).toBeVisible();
  await page.clock.runFor(20_000);
  await expect(title(page)).toHaveText('Talk 1');
  await expect(page.locator('.ring-sparks span').first()).toHaveCSS('animation-name', 'none');
  // theme.css shortens every transition to next to nothing.
  expect(await front(page).evaluate((card) => parseFloat(getComputedStyle(card).transitionDuration))).toBeLessThan(0.01);
  await page.locator('.ring-button.is-next').click();
  await expect(title(page)).toHaveText('Talk 2');
});

/** /videos, or the address of one video, with talks on two subjects. */
async function library(page: Page, path = '/videos', videos = [...RING.map((v, i) => ({ ...v, publishedAt: `2026-06-0${9 - i}T00:00:00.000Z` })), ...CLASSES]) {
  await useFakeYouTube(page);
  await page.route('**/api/videos?home=1', (route) => route.fulfill({ json: { data: { ring: RING, shorts: HOME_SHORTS } satisfies HomeVideos } }));
  await page.route(/\/api\/videos$/, (route) => route.fulfill({ json: { data: { videos, shorts: videos.length ? SHORTS : [] } satisfies VideoLibrary } }));
  await page.route(/\/api\/videos\/[\w-]+$/, (route) => {
    const v = [...videos, ...SHORTS].find((v) => route.request().url().endsWith(v.id))!;
    return route.fulfill({ json: { data: { ...v, description: '', next: videos.filter((o) => o.id !== v.id).slice(0, 8) } satisfies VideoDetail } });
  });
  await page.goto(path);
  await page.locator('.ring-button.is-pause').dispatchEvent('click');
}
const grid = (page: Page) => page.locator('.video-grid li');

test('the page with all videos: subjects, classes in their order, and every video with its own address', async ({ page }) => {
  await library(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Satsang with Maharaj Ji');
  // Only subjects that have videos can be chosen.
  await expect(page.locator('.library-filter button')).toHaveText(['All subjects', 'Sankhya philosophy', 'Life and spirituality']);
  await expect(grid(page)).toHaveCount(12);
  await page.getByRole('button', { name: 'Show 2 more videos' }).click();
  await expect(grid(page)).toHaveCount(14);
  await page.getByRole('button', { name: 'Sankhya philosophy' }).click();
  await expect(grid(page).locator('.video-title')).toContainText(['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5']);

  await page.evaluate(() => ((window as unknown as { same: boolean }).same = true));
  await grid(page).nth(1).locator('button').click();
  await playing(page);
  await expect(page).toHaveURL(/\/videos\/video-id-52$/);
  await expect(page).toHaveTitle(/^Class 2 \|/);
  // "Next" stays in the chosen subject.
  await page.locator('.player-steps button').last().click();
  await expect(page).toHaveURL(/\/videos\/video-id-53$/);
  await playing(page);
  await page.goBack();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page).toHaveURL(/\/videos$/);
  await expect(grid(page)).toHaveCount(5);
  await expect(grid(page).nth(1).locator('button')).toBeFocused();

  await expect(page.locator('.shorts')).toHaveCount(2);
  await page.getByRole('button', { name: 'Watch: Short 7', exact: true }).click();
  await shortPlays(page, 7);
  await expect(page).toHaveURL(/\/videos\/video-id-27$/);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/videos$/);
  expect(await page.evaluate(() => (window as unknown as { same?: boolean }).same)).toBe(true);
});

test('a link to a video opens it, and closing shows the library', async ({ page, context, isMobile }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await library(page, '/videos/video-id-52');
  await expect(page.locator('#player-title')).toHaveText('Class 2');
  await playing(page);
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.getByRole('button', { name: 'Link copied' })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(new URL(copied).pathname).toMatch(/\/videos\/video-id-52$/);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page).toHaveURL(/\/videos$/);
  if (isMobile) return;
  await page.goto(page.url() + '/video-id-23');
  await shortPlays(page, 3);
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible();
});

test('a link to a video that is gone says so, and the page works', async ({ page }) => {
  await library(page, '/videos/video-id-99');
  await expect(page.locator('.satsang-note')).toContainText('no longer on this website');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await grid(page).first().locator('button').click();
  await playing(page);
});

test('with one or two chosen videos there are plain cards, and the link to all of them', async ({ page }) => {
  await useFakeYouTube(page);
  await page.route('**/api/videos?home=1', (route) => route.fulfill({ json: { data: { ring: RING.slice(0, 2), shorts: [] } satisfies HomeVideos } }));
  await page.goto('/');
  await expect(grid(page)).toHaveCount(2);
  await expect(page.locator('.ring')).toHaveCount(0);
  await grid(page).first().locator('button').click();
  await playing(page);
  await page.goBack();
  await page.getByRole('link', { name: 'See all videos' }).click();
  await expect(page).toHaveURL(/\/videos$/);
});

test('without videos the home page has no such section', async ({ page }) => {
  await useFakeYouTube(page);
  await page.route('**/api/videos?home=1', (route) => route.fulfill({ json: { data: { ring: [], shorts: [] } } }));
  await page.goto('/');
  await expect(page.locator('#featured-courses')).toBeVisible();
  await expect(page.locator('.satsang')).toHaveCount(0);
});

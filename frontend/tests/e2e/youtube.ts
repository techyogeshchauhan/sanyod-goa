import type { Page } from '@playwright/test';

/** What the tests can ask the stand-in player: window.fakeYouTube. There may be two players, one for the long videos and one for the Shorts. */
export interface FakeYouTube {
  /** Videos that were told to play, in order. */
  played: string[];
  /** Players that play at this moment. */
  playing: number;
  /** The one that was told to play last. */
  id: string;
  time: number;
  muted: boolean;
  rate: number;
}
declare global {
  interface Window {
    readonly fakeYouTube: FakeYouTube;
  }
}

/** Runs in the page instead of YouTube's script. Every video is 100 s long; its clock runs while it plays. */
function script(unavailable: string[]) {
  const LENGTH = 100;
  const players: Player[] = [];
  let last: Player | undefined;
  const played: string[] = [];
  Object.defineProperty(window, 'fakeYouTube', {
    get: (): FakeYouTube => ({ played, playing: players.filter((p) => p.state === 1).length, id: last?.id ?? '', time: last?.time ?? 0, muted: last?.muted ?? false, rate: last?.rate ?? 1 }),
  });
  let made = 0;
  class Player {
    frame = document.createElement('iframe');
    state = -1;
    id = '';
    time = 0;
    muted = false;
    rate = 1;
    timer: number;
    constructor(
      element: HTMLElement,
      private options: { videoId: string; playerVars: { autoplay: number }; events: Record<string, (e: { data: number }) => void> },
    ) {
      players.push(this);
      this.frame.dataset.made = String(++made);
      this.frame.srcdoc = '<body style="margin:0;background:linear-gradient(135deg,#31451f,#7d8a4a)">';
      element.replaceWith(this.frame);
      this.timer = window.setInterval(() => this.tick(), 100);
      window.setTimeout(() => {
        options.events.onReady!({ data: 0 });
        // Otherwise it waits with the picture of this video.
        if (options.playerVars.autoplay) this.loadVideoById(options.videoId);
      }, 50);
    }
    tick() {
      if (this.state !== 1) return;
      this.time += 0.1 * this.rate;
      if (this.time >= LENGTH) this.change(0);
    }
    change(state: number) {
      this.state = state;
      this.options.events.onStateChange!({ data: state });
    }
    loadVideoById(id: string) {
      // As the real one does: it first reports that the last video stopped.
      if (this.state === 1) this.change(2);
      last = this;
      this.id = id;
      this.time = 0;
      played.push(id);
      if (unavailable.includes(id)) this.options.events.onError!({ data: 150 });
      else window.setTimeout(() => this.id === id && this.change(1), 50);
    }
    playVideo() {
      if (this.state === 0) this.time = 0;
      this.change(1);
    }
    pauseVideo() {
      this.change(2);
    }
    stopVideo() {
      this.id = '';
      this.change(5);
    }
    seekTo(to: number) {
      this.time = to;
    }
    mute() {
      this.muted = true;
    }
    unMute() {
      this.muted = false;
    }
    setVolume() {}
    setPlaybackRate(rate: number) {
      this.rate = rate;
    }
    getCurrentTime = () => this.time;
    getDuration = () => LENGTH;
    getPlayerState = () => this.state;
    getVideoLoadedFraction = () => 0.4;
    getIframe = () => this.frame;
    destroy() {
      window.clearInterval(this.timer);
      this.frame.remove();
      players.splice(players.indexOf(this), 1);
    }
  }
  (window as unknown as { YT: unknown }).YT = { Player };
  window.onYouTubeIframeAPIReady?.();
}

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

/**
 * Puts the stand-in in the place of YouTube's player script. Returns the addresses asked of YouTube's player so far.
 * For tests that use Playwright's own `test`: the one in helpers.ts fetches outside addresses before this is asked.
 */
export async function useFakeYouTube(page: Page, { unavailable = [] as string[], blocked = false } = {}): Promise<string[]> {
  const asked: string[] = [];
  page.on('request', (r) => {
    if (/(^|\.)(youtube|youtube-nocookie|googlevideo)\.com$/.test(new URL(r.url()).host)) asked.push(r.url());
  });
  await page.route(/^https:/, (route) => route.fulfill(route.request().resourceType() === 'image' ? { contentType: 'image/png', body: PIXEL } : { body: '' }));
  await page.route('https://www.youtube.com/iframe_api', (route) => route.fulfill({ contentType: 'text/javascript', body: `(${script.toString()})(${JSON.stringify(unavailable)})` }));
  if (blocked) await page.route('https://www.youtube.com/iframe_api', (route) => route.abort());
  // Nothing of these tests may reach the real one.
  await page.route(/^https:\/\/www\.youtube(-nocookie)?\.com\/embed\//, (route) => route.fulfill({ contentType: 'text/html', body: '<p>embed</p>' }));
  return asked;
}

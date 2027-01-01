import { vi } from 'vitest';
import recorded from './fixtures/channel.json';

/**
 * Stands in for the YouTube Data API. It answers from fixtures/channel.json, the public channel as it was
 * on 1 January 2027 (60 Shorts, 50 videos, one recorded live stream), in the shape of the real API.
 */
export type Item = Omit<(typeof recorded)[number], 'snippet'> & { snippet: Omit<(typeof recorded)[number]['snippet'], 'thumbnails'> & { thumbnails: Record<string, unknown> } };

export interface FakeChannel {
  items: Item[];
  /** Answer of every request, instead of data. */
  failure: { status: number; message: string } | null;
  requests: URL[];
}

const PER_PAGE = 50;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export function fakeYouTube(): FakeChannel {
  const channel: FakeChannel = { items: structuredClone(recorded) as Item[], failure: null, requests: [] };
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    channel.requests.push(url);
    if (!url.href.startsWith('https://www.googleapis.com/youtube/v3/')) throw new Error(`Unexpected request: ${url}`);
    if (new Headers(init?.headers).get('x-goog-api-key') !== 'test-key') return json({ error: { message: 'API key not valid.' } }, 400);
    if (channel.failure) return json({ error: { message: channel.failure.message } }, channel.failure.status);
    const at = url.pathname.split('/').pop();
    if (at === 'channels') return json({ items: [{ contentDetails: { relatedPlaylists: { uploads: 'UUtest' } } }] });
    if (at === 'playlistItems') {
      const from = Number(url.searchParams.get('pageToken') ?? 0);
      const open = channel.items.filter((i) => i.status.privacyStatus === 'public');
      const next = from + PER_PAGE;
      return json({ items: open.slice(from, next).map((i) => ({ contentDetails: { videoId: i.id } })), ...(next < open.length ? { nextPageToken: String(next) } : {}) });
    }
    const ids = url.searchParams.get('id')!.split(',');
    if (ids.length > PER_PAGE) return json({ error: { message: 'Too many IDs' } }, 400);
    return json({ items: channel.items.filter((i) => ids.includes(i.id) && i.status.privacyStatus !== 'private') });
  });
  return channel;
}

export const sampleVideo = (id: string, title: string, over: { duration?: string; short?: boolean } = {}): Item => ({
  id,
  snippet: { publishedAt: '2027-01-02T00:00:00.000Z', title, description: '', liveBroadcastContent: 'none', thumbnails: { maxres: {} } },
  contentDetails: { duration: over.duration ?? 'PT5M' },
  status: { privacyStatus: 'public', embeddable: true },
  player: over.short ? { embedWidth: '405', embedHeight: '720' } : { embedWidth: '1280', embedHeight: '720' },
});

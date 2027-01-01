import { z } from 'zod';
import { env } from '../../config/env';

/** The official YouTube Data API v3. One check of the channel costs about 6 of the 10,000 free units per day. */
const API = 'https://www.googleapis.com/youtube/v3';
const PER_REQUEST = 50;
/** Upright videos of up to three minutes are Shorts; those uploaded before 15 October 2024 only up to one. YouTube rounds some up by a second. */
const shortMaxSec = (publishedAt: Date) => (publishedAt < new Date('2024-10-15') ? 61 : 181);

export interface ChannelVideoData {
  youtubeId: string;
  title: string;
  description: string;
  durationSec: number | null;
  publishedAt: Date;
  hd: boolean;
  isShort: boolean;
  /** Public, and its owner allows it on other websites. */
  isPlayable: boolean;
}

/** YouTube's answer was an error, or not what it promises. The message is for the admin panel. */
export class YouTubeError extends Error {}

const errorBody = z.object({ error: z.object({ message: z.string() }) });

async function call<T>(path: string, params: Record<string, string>, schema: z.ZodType<T>): Promise<T> {
  if (!env.YOUTUBE_API_KEY) throw new YouTubeError('No YouTube key is set up on the server (YOUTUBE_API_KEY).');
  let res: Response;
  let body: unknown;
  try {
    res = await fetch(`${API}/${path}?${new URLSearchParams(params)}`, {
      // As a header, so the key never shows up in an address or a log.
      headers: { 'X-Goog-Api-Key': env.YOUTUBE_API_KEY, Accept: 'application/json' },
      signal: AbortSignal.timeout(20_000),
    });
    body = await res.json();
  } catch {
    throw new YouTubeError('YouTube could not be reached.');
  }
  if (!res.ok) {
    const reason = errorBody.safeParse(body).data?.error.message.replace(/<[^>]*>/g, '').slice(0, 300);
    throw new YouTubeError(`YouTube refused the request (${res.status})${reason ? `: ${reason}` : '.'}`);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new YouTubeError('YouTube sent an answer the website does not understand.');
  return parsed.data;
}

const channels = z.object({ items: z.array(z.object({ contentDetails: z.object({ relatedPlaylists: z.object({ uploads: z.string() }) }) })).optional() });
const uploads = z.object({ nextPageToken: z.string().optional(), items: z.array(z.object({ contentDetails: z.object({ videoId: z.string() }) })) });
const videos = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      snippet: z.object({
        publishedAt: z.coerce.date(),
        title: z.string(),
        description: z.string(),
        liveBroadcastContent: z.string().optional(),
        thumbnails: z.record(z.string(), z.unknown()).optional(),
      }),
      contentDetails: z.object({ duration: z.string().optional() }),
      status: z.object({ privacyStatus: z.string(), embeddable: z.boolean().optional() }),
      player: z.object({ embedWidth: z.coerce.number().optional(), embedHeight: z.coerce.number().optional() }).optional(),
    }),
  ),
});

/** IDs of every upload, newest first. */
export async function fetchUploads(): Promise<string[]> {
  const channel = await call('channels', { part: 'contentDetails', id: env.YOUTUBE_CHANNEL_ID }, channels);
  const playlistId = channel.items?.[0]?.contentDetails.relatedPlaylists.uploads;
  if (!playlistId) throw new YouTubeError('YouTube does not know this channel (YOUTUBE_CHANNEL_ID).');
  const ids: string[] = [];
  let pageToken: string | undefined;
  do {
    const page = await call('playlistItems', { part: 'contentDetails', playlistId, maxResults: String(PER_REQUEST), ...(pageToken && { pageToken }) }, uploads);
    ids.push(...page.items.map((i) => i.contentDetails.videoId));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return [...new Set(ids)];
}

/** "PT1H18M9S" in seconds. A live stream has no length until it is processed. */
export function seconds(duration: string | undefined): number | null {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(duration ?? '');
  if (!m) return null;
  const [d, h, min, s] = m.slice(1).map((v) => Number(v ?? 0)) as [number, number, number, number];
  return d * 86_400 + h * 3600 + min * 60 + s || null;
}

/** What YouTube knows about these videos. Deleted and private ones are missing in the answer. */
export async function fetchVideos(ids: string[]): Promise<ChannelVideoData[]> {
  const out: ChannelVideoData[] = [];
  for (let i = 0; i < ids.length; i += PER_REQUEST) {
    const part = ids.slice(i, i + PER_REQUEST);
    // maxHeight and maxWidth make YouTube tell the shape of the picture, the only official sign of a Short.
    const page = await call('videos', { part: 'snippet,contentDetails,status,player', id: part.join(','), maxHeight: '720', maxWidth: '1280' }, videos);
    for (const v of page.items) {
      const durationSec = seconds(v.contentDetails.duration);
      const upright = (v.player?.embedHeight ?? 0) > (v.player?.embedWidth ?? 0);
      out.push({
        youtubeId: v.id,
        title: v.snippet.title,
        description: v.snippet.description,
        durationSec,
        publishedAt: v.snippet.publishedAt,
        hd: Boolean(v.snippet.thumbnails?.maxres),
        isShort: upright && durationSec !== null && durationSec <= shortMaxSec(v.snippet.publishedAt),
        // A stream that is announced or still running is added once it is over.
        isPlayable: v.status.privacyStatus === 'public' && v.status.embeddable !== false && !['live', 'upcoming'].includes(v.snippet.liveBroadcastContent ?? ''),
      });
    }
  }
  return out;
}

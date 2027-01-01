import { env } from '../../config/env';
import { ChannelVideo } from '../../models/ChannelVideo';
import { CourseVideo } from '../../models/CourseVideo';
import selection from '../../scripts/seed-data/channel-videos.json';
import { CHANNEL_DATA_DAYS } from '../../shared/constants';
import type { ChannelSyncResult, ChannelVideoStatus, VideoSubject } from '../../shared/types/video';
import { languageOf } from '../../shared/utils/i18n';
import { logger } from '../../utils/logger';
import { clearCache } from '../cache';
import { fetchUploads, fetchVideos, YouTubeError, type ChannelVideoData } from './client';

const HOUR_MS = 3_600_000;
const EVERY_MS = 6 * HOUR_MS;

/** The first selection: what an admin would have entered by hand for the videos of January 2027. */
interface Chosen {
  id: string;
  subject: VideoSubject | '';
  part?: number;
  ring?: number;
  /** Published unless it says hidden. */
  status?: 'hidden';
  hi: string;
  en: string;
}
const CHOSEN = new Map((selection as Chosen[]).map((c) => [c.id, c]));

/** A title as it is on YouTube, without hashtag signs and double spaces. An admin can write a better one. */
export const cleanTitle = (title: string): string => title.replace(/#/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,।|:-]+|[\s,|:-]+$/g, '') || title;

/** A first guess for the admin. Checked in this order. */
const HINTS: [RegExp, VideoSubject][] = [
  [/गीता.*श्लोक|geeta|gita/i, 'gita'],
  [/सांख्य|sankhya/i, 'sankhya'],
  [/ध्यान|कुंडलिनी|कुण्डलिनी|साधना|प्राण|ॐ|शिवालय|meditation|kundalini/i, 'meditation'],
  [/गुरुकुल|gurukul|शिविर|कुम्भ|कुंभ/i, 'gurukul'],
  [/yogi|योगी|ब्रह्मा|महावीर/i, 'yogis'],
  [/भारत|india/i, 'india'],
];
export const suggestSubject = (title: string, isShort: boolean): VideoSubject | '' =>
  HINTS.find(([words, subject]) => words.test(title) && (subject !== 'gita' || isShort))?.[1] ?? '';

function newRecord(v: ChannelVideoData) {
  const chosen = CHOSEN.get(v.youtubeId);
  const title = cleanTitle(v.title);
  return chosen
    ? {
        title: chosen.en,
        i18n: { hi: { title: chosen.hi }, en: { title: chosen.en } },
        subject: chosen.subject,
        part: chosen.part ?? null,
        ringPosition: chosen.ring ?? null,
        status: (chosen.status ?? 'published') as ChannelVideoStatus,
      }
    : { title, i18n: { [languageOf(title)]: { title } }, subject: suggestSubject(title, v.isShort), status: 'new' as ChannelVideoStatus };
}

const fromYouTube = (v: ChannelVideoData) => ({ sourceTitle: v.title, description: v.description, durationSec: v.durationSec, publishedAt: v.publishedAt, hd: v.hd });

async function readChannel(): Promise<ChannelSyncResult> {
  const uploads = await fetchUploads();
  if (!uploads.length) throw new YouTubeError('YouTube listed no videos for the channel.');
  const known = await ChannelVideo.find({}, 'youtubeId isAvailable');
  const found = new Map((await fetchVideos([...new Set([...uploads, ...known.map((k) => k.youtubeId)])])).map((v) => [v.youtubeId, v]));
  const playable = (id: string) => found.get(id)?.isPlayable ?? false;

  // Nothing has been written so far. Half of the library gone at once is a fault on YouTube's side, not a decision.
  const shown = known.filter((k) => k.isAvailable);
  const lost = shown.filter((k) => !playable(k.youtubeId));
  if (lost.length > 5 && lost.length > shown.length / 2) throw new YouTubeError(`YouTube suddenly misses ${lost.length} of ${shown.length} videos, so nothing was changed.`);

  const checkedAt = new Date();
  const ids = new Set(known.map((k) => k.youtubeId));
  // Lessons of courses are sold: one that turns up on the channel must not become free to watch here.
  const lessons = new Set(await CourseVideo.distinct('youtubeId'));
  const added = uploads.flatMap((id) => {
    const v = found.get(id);
    return v?.isPlayable && !ids.has(id) && !lessons.has(id) ? [v] : [];
  });
  await ChannelVideo.bulkWrite([
    ...known.map(({ youtubeId }) => {
      const v = found.get(youtubeId);
      // YouTube's rules: data of a video that is gone is not kept. The admins' own choices stay, in case it returns.
      const fields = v && playable(youtubeId) ? { ...fromYouTube(v), isAvailable: true } : { sourceTitle: '', description: '', isAvailable: false };
      return { updateOne: { filter: { youtubeId }, update: { $set: { ...fields, checkedAt } } } };
    }),
    // An upsert, so two checks at the same time cannot add a video twice.
    ...added.map((v) => ({
      updateOne: {
        filter: { youtubeId: v.youtubeId },
        update: { $setOnInsert: { ...newRecord(v), ...fromYouTube(v), kind: v.isShort ? ('short' as const) : ('video' as const), isAvailable: true, checkedAt } },
        upsert: true,
      },
    })),
  ]);
  clearCache();
  return { added: added.length, lost: lost.length, total: known.length + added.length };
}

let running: Promise<ChannelSyncResult> | null = null;
let lastError: string | null = null;
export const lastChannelError = () => lastError;

/** Reads the channel. Any failure leaves the videos as they are. Callers at the same time share one check. */
export function syncChannel(): Promise<ChannelSyncResult> {
  running ??= readChannel()
    .then((result) => {
      lastError = null;
      return result;
    })
    .catch((err: unknown) => {
      lastError = err instanceof YouTubeError ? err.message : 'The videos could not be saved.';
      throw err;
    })
    .finally(() => {
      running = null;
    });
  return running;
}

/** When YouTube last answered; null = never. */
export async function lastChannelCheck(): Promise<Date | null> {
  return (await ChannelVideo.findOne({}, 'checkedAt').sort({ checkedAt: -1 }).lean())?.checkedAt ?? null;
}

/** Older data is not shown (modules/videos) and not kept either. */
export const oldestAllowed = () => new Date(Date.now() - CHANNEL_DATA_DAYS * 24 * HOUR_MS);

async function forgetOldData() {
  await ChannelVideo.updateMany({ checkedAt: { $lt: oldestAllowed() }, sourceTitle: { $ne: '' } }, { $set: { sourceTitle: '', description: '', durationSec: null } });
}

/** Reads the channel every six hours. A restart does not repeat a recent check. Returns a function that stops it. */
export function startChannelSync(): () => void {
  async function tick() {
    try {
      const last = await lastChannelCheck();
      if (env.YOUTUBE_API_KEY && (!last || Date.now() - last.getTime() > EVERY_MS - HOUR_MS / 2)) {
        const result = await syncChannel();
        logger.info(result, 'YouTube channel read');
      }
    } catch (err) {
      logger.warn({ reason: err instanceof Error ? err.message : err }, 'The YouTube channel could not be read; the videos stay as they are');
    }
    await forgetOldData().catch((err: unknown) => logger.warn({ err }, 'Old YouTube data could not be removed'));
  }
  if (!env.YOUTUBE_API_KEY) logger.warn('YOUTUBE_API_KEY is not set, so new videos of the channel are not found');
  void tick();
  // Every hour, because a failed check is tried again at the next one.
  const timer = setInterval(() => void tick(), HOUR_MS);
  timer.unref();
  return () => clearInterval(timer);
}

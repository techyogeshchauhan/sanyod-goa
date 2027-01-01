import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate';
import { ChannelVideo, type ChannelVideoDoc } from '../../models/ChannelVideo';
import { i18nOf } from '../../models/i18n';
import { browserCache, cached } from '../../services/cache';
import { shortText } from '../../services/youtube/shortText';
import { oldestAllowed } from '../../services/youtube/sync';
import type { HomeVideos, VideoDetail, VideoLibrary, VideoSummary } from '../../shared/types/video';
import { asyncHandler } from '../../utils/asyncHandler';
import { notFound } from '../../utils/errors';

export const videosRouter = Router();

/** With fewer chosen ones, the newest videos fill the ring up to this number. */
const RING_MIN = 5;
const HOME_SHORTS = 12;
const NEXT = 8;

/** What visitors may see: published, still on YouTube, and confirmed by it within the last 30 days. */
export const visibleVideos = () => ({ status: 'published' as const, isAvailable: true, checkedAt: { $gte: oldestAllowed() } });

function toSummary(v: ChannelVideoDoc): VideoSummary {
  return {
    id: v.youtubeId,
    kind: v.kind,
    title: v.title,
    ...i18nOf(v, ['title']),
    subject: v.subject ?? '',
    part: v.part ?? null,
    durationSec: v.durationSec ?? null,
    publishedAt: v.publishedAt.toISOString(),
    hd: v.hd ?? false,
  };
}

const inSeries = (a: VideoSummary, b: VideoSummary) => (a.part ?? Infinity) - (b.part ?? Infinity) || b.publishedAt.localeCompare(a.publishedAt);

const load = () =>
  cached('videos', async () => {
    const all = await ChannelVideo.find(visibleVideos(), '-description').sort({ publishedAt: -1, _id: 1 });
    const ring = all.filter((v) => v.kind === 'video' && v.ringPosition).sort((a, b) => a.ringPosition! - b.ringPosition!);
    const list = all.map(toSummary);
    const shorts = list.filter((v) => v.kind === 'short');
    return {
      ring: ring.map((v) => v.youtubeId),
      videos: list.filter((v) => v.kind === 'video'),
      gita: shorts.filter((v) => v.subject === 'gita').sort(inSeries),
      otherShorts: shorts.filter((v) => v.subject !== 'gita'),
    };
  });

videosRouter.get(
  '/',
  browserCache(),
  validate({ query: z.object({ home: z.literal('1').optional() }) }),
  asyncHandler(async (req, res) => {
    const { ring, videos, gita, otherShorts } = await load();
    if (!req.query.home) {
      res.json({ data: { videos, shorts: [...gita, ...otherShorts] } satisfies VideoLibrary });
      return;
    }
    const chosen = ring.flatMap((id) => videos.find((v) => v.id === id) ?? []);
    const filler = videos.filter((v) => !ring.includes(v.id)).slice(0, Math.max(0, RING_MIN - chosen.length));
    // As in the library: the Gita from its first verse, then the newest messages.
    const messages = otherShorts.slice(0, Math.max(HOME_SHORTS / 2, HOME_SHORTS - gita.length));
    res.json({ data: { ring: [...chosen, ...filler], shorts: [...gita.slice(0, HOME_SHORTS - messages.length), ...messages] } satisfies HomeVideos });
  }),
);

videosRouter.get(
  '/:id',
  browserCache(),
  validate({ params: z.object({ id: z.string().regex(/^[\w-]{11}$/, 'Video not found') }) }),
  asyncHandler(async (req, res) => {
    const id = req.params.id!;
    const data = await cached<VideoDetail | null>(`video:${id}`, async () => {
      const [doc, lists] = await Promise.all([ChannelVideo.findOne({ ...visibleVideos(), youtubeId: id }), load()]);
      if (!doc) return null;
      const video = toSummary(doc);
      const all = video.kind === 'short' ? [...lists.gita, ...lists.otherShorts] : lists.videos;
      const same = all.filter((v) => v.subject === video.subject).sort(inSeries);
      const at = same.findIndex((v) => v.id === id);
      const others = all.filter((v) => v.subject !== video.subject);
      return { ...video, description: shortText(doc.description ?? ''), next: [...same.slice(at + 1), ...same.slice(0, at), ...others].slice(0, NEXT) };
    });
    if (!data) throw notFound('Video not found');
    res.json({ data });
  }),
);

import { Router } from 'express';
import { env } from '../../config/env';
import { validate } from '../../middleware/validate';
import { ChannelVideo, type ChannelVideoDoc } from '../../models/ChannelVideo';
import { i18nOf } from '../../models/i18n';
import { clearCache } from '../../services/cache';
import { YouTubeError } from '../../services/youtube/client';
import { lastChannelCheck, lastChannelError, syncChannel } from '../../services/youtube/sync';
import { channelVideoListSchema, channelVideoSchema, idParamSchema } from '../../shared/schemas/admin';
import type { z } from '../../shared/schemas/zod';
import type { AdminChannelVideo, ChannelState } from '../../shared/types/video';
import { asyncHandler } from '../../utils/asyncHandler';
import { AppError, badRequest, notFound } from '../../utils/errors';
import { audit, iso, paged, searchFilter, skip } from './helpers';

// Videos of Maharaj Ji's YouTube channel. Mounted after requireAdmin and CSRF protection in the admin router.
export const adminVideosRouter = Router();

function toAdminVideo(v: ChannelVideoDoc): AdminChannelVideo {
  return {
    id: String(v._id),
    youtubeId: v.youtubeId,
    kind: v.kind,
    title: v.title,
    ...i18nOf(v, ['title']),
    sourceTitle: v.sourceTitle ?? '',
    subject: v.subject ?? '',
    part: v.part ?? null,
    ringPosition: v.ringPosition ?? null,
    status: v.status,
    isAvailable: v.isAvailable ?? true,
    durationSec: v.durationSec ?? null,
    publishedAt: v.publishedAt.toISOString(),
    hd: v.hd ?? false,
  };
}

adminVideosRouter.get(
  '/',
  validate({ query: channelVideoListSchema }),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as z.infer<typeof channelVideoListSchema>;
    const filter = {
      ...searchFilter(q.q, ['title', 'sourceTitle', 'youtubeId', 'i18n.hi.title']),
      ...(q.status === 'unavailable' ? { isAvailable: false } : q.status ? { status: q.status, isAvailable: true } : {}),
      ...(q.kind ? { kind: q.kind } : {}),
      ...(q.subject ? { subject: q.subject } : {}),
    };
    const [items, total] = await Promise.all([ChannelVideo.find(filter).sort({ publishedAt: -1, _id: 1 }).skip(skip(q)).limit(q.pageSize), ChannelVideo.countDocuments(filter)]);
    res.json(paged(items.map(toAdminVideo), total, q));
  }),
);

adminVideosRouter.get(
  '/state',
  asyncHandler(async (_req, res) => {
    const [last, unavailable] = await Promise.all([lastChannelCheck(), ChannelVideo.countDocuments({ isAvailable: false })]);
    res.json({ data: { hasKey: Boolean(env.YOUTUBE_API_KEY), lastCheckAt: iso(last), lastError: lastChannelError(), unavailable } satisfies ChannelState });
  }),
);

adminVideosRouter.post(
  '/sync',
  asyncHandler(async (req, res) => {
    const result = await syncChannel().catch((err: unknown) => {
      if (err instanceof YouTubeError) throw new AppError(502, 'YOUTUBE_ERROR', err.message);
      throw err;
    });
    await audit(req, 'videos.sync', 'ChannelVideo', undefined, { ...result });
    res.json({ data: result });
  }),
);

adminVideosRouter.patch(
  '/:id',
  validate({ params: idParamSchema, body: channelVideoSchema }),
  asyncHandler(async (req, res) => {
    const input = req.body as z.infer<typeof channelVideoSchema>;
    const video = await ChannelVideo.findById(req.params.id);
    if (!video) throw notFound('Video not found');
    video.set(Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)));
    if (video.kind === 'short') {
      if (input.ringPosition) throw badRequest('Only long videos fit into the ring.', { ringPosition: 'Only long videos fit into the ring.' });
      video.ringPosition = null;
    }
    await video.save();
    // One video per place: whoever had it before leaves the ring.
    if (input.ringPosition) await ChannelVideo.updateMany({ _id: { $ne: video._id }, ringPosition: input.ringPosition }, { $set: { ringPosition: null } });
    clearCache();
    await audit(req, 'videos.update', 'ChannelVideo', video._id, { title: video.title, status: video.status });
    res.json({ data: toAdminVideo(video) });
  }),
);

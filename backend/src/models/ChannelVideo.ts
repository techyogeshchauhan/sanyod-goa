import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { CHANNEL_VIDEO_KINDS, CHANNEL_VIDEO_STATUSES, RING_SIZE, VIDEO_SUBJECTS } from '../shared/constants';
import { i18nField } from './i18n';

/**
 * A video or Short of Maharaj Ji's YouTube channel. services/youtube/sync.ts fills in what comes from
 * YouTube; title, subject, part, ring position and status belong to the admins.
 */
const channelVideoSchema = new Schema(
  {
    youtubeId: { type: String, required: true, unique: true, match: /^[\w-]{11}$/ },
    kind: { type: String, enum: CHANNEL_VIDEO_KINDS, required: true },

    // Chosen by the admins
    title: { type: String, required: true, trim: true },
    /** The title in Hindi and English (shared/utils/i18n). */
    i18n: i18nField,
    subject: { type: String, enum: [...VIDEO_SUBJECTS, ''], default: '' },
    /** Place in a series: class, chapter or Gita verse. */
    part: { type: Number, min: 1, default: null },
    /** Place in the ring of the home page. */
    ringPosition: { type: Number, min: 1, max: RING_SIZE, default: null },
    status: { type: String, enum: CHANNEL_VIDEO_STATUSES, default: 'new', required: true },

    // From YouTube. View counts are not stored: its rules allow that for 30 days only.
    sourceTitle: { type: String, default: '' },
    description: { type: String, default: '' },
    durationSec: { type: Number, min: 0, default: null },
    publishedAt: { type: Date, required: true },
    hd: { type: Boolean, default: false },
    /** false: deleted, private or not allowed on other websites. */
    isAvailable: { type: Boolean, default: true },
    /** When YouTube last confirmed all this. */
    checkedAt: { type: Date, required: true },
  },
  { timestamps: true },
);

channelVideoSchema.index({ status: 1, isAvailable: 1, kind: 1, publishedAt: -1 });

export type ChannelVideoAttrs = InferSchemaType<typeof channelVideoSchema>;
export type ChannelVideoDoc = HydratedDocument<ChannelVideoAttrs>;
export const ChannelVideo = model('ChannelVideo', channelVideoSchema);

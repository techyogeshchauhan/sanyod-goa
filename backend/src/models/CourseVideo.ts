import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { LESSON_KINDS, NATURES } from '../shared/constants';
import { i18nField } from './i18n';

/** Lessons of a course: videos (PHP: rows returned by get_videos.php?subject_id=), texts and PDFs. */
function isVideo(this: { kind?: string | null }) {
  return (this.kind ?? 'video') === 'video';
}

const courseVideoSchema = new Schema(
  {
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    kind: { type: String, enum: LESSON_KINDS, default: 'video' },
    title: { type: String, required: true, trim: true },
    /** Texts in Hindi and English (shared/utils/i18n). */
    i18n: i18nField,
    /** YouTube video ID only (e.g. ey3lX6OpVps); the embed URL is built by the client. */
    youtubeId: { type: String, trim: true, match: /^[\w-]{6,20}$/, required: isVideo },
    /** Text lesson, with simple formatting. Paid like a video: never part of a list. */
    body: { type: String, default: '' },
    /** Private storage key of a PDF lesson. Never served directly. */
    pdf: { type: String, select: false },
    isFree: { type: Boolean, default: false }, // data-free=1
    /** Results of the personality test that suggest this lesson. Not set = never chosen (seed-recommendations). */
    recommendedFor: { type: [{ type: String, enum: NATURES }], default: undefined },
    sortOrder: { type: Number, default: 0 },
    durationSec: { type: Number, min: 0 },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true },
);

courseVideoSchema.index({ course: 1, sortOrder: 1 });

export type CourseVideoAttrs = InferSchemaType<typeof courseVideoSchema>;
export type CourseVideoDoc = HydratedDocument<CourseVideoAttrs>;
export const CourseVideo = model('CourseVideo', courseVideoSchema);

import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { COURSE_TYPES, NATURES } from '../shared/constants';
import type { CourseSummary } from '../shared/types/course';
import { originalPrice } from '../shared/utils/text';
import { publicUrl } from '../services/storage';
import { COURSE_TEXTS, i18nField, i18nOf } from './i18n';

const courseSchema = new Schema(
  {
    legacyId: { type: Number, unique: true, sparse: true },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    /** Public path (frontend/public), e.g. /Courses/1769870100_109497.png */
    image: { type: String, required: true },
    price: { type: Number, required: true, min: 0 }, // paise
    discountPercent: { type: Number, default: 0, min: 0, max: 99 },
    /** Own UPI ID (super admin only); empty = the site default. See services/payTo. */
    upiId: { type: String, trim: true, default: '' },
    /** QR picture uploaded for exactly this UPI ID; empty = the page draws one. */
    qrImage: { type: String, default: '' },
    /** Texts in Hindi and English (shared/utils/i18n). */
    i18n: i18nField,
    level: { type: String, default: '' },
    hasCertificate: { type: Boolean, default: false },
    type: { type: String, enum: COURSE_TYPES, default: 'video' },
    /** Books the course is based on; its page shows them with their awards. */
    books: { type: [{ type: Schema.Types.ObjectId, ref: 'Book' }], default: [] },
    /** Darshan and Health topics whose pages show this course. */
    topics: { type: [{ type: Schema.Types.ObjectId, ref: 'Topic' }], default: [], index: true },
    /** Results of the personality test that suggest this course. Not set = never chosen (seed-recommendations). */
    recommendedFor: { type: [{ type: String, enum: NATURES }], default: undefined },
    /** Denormalised count of published lessons of every kind (the name dates from when all were videos). */
    videoCount: { type: Number, default: 0, min: 0 },
    /** Position in the home page "Most Popular" list (1 = first); null = not listed. */
    popularRank: { type: Number, default: null },
    isPublished: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
);

courseSchema.index({ isPublished: 1, sortOrder: 1, createdAt: -1 });

export type CourseAttrs = InferSchemaType<typeof courseSchema>;
export type CourseDoc = HydratedDocument<CourseAttrs>;
export const Course = model('Course', courseSchema);

export function toCourseSummary(c: CourseDoc): CourseSummary {
  return {
    id: c.id as string,
    legacyId: c.legacyId ?? null,
    slug: c.slug,
    title: c.title,
    description: c.description ?? '',
    ...i18nOf(c, COURSE_TEXTS),
    image: publicUrl(c.image) ?? '',
    price: c.price,
    discountPercent: c.discountPercent ?? 0,
    originalPrice: originalPrice(c.price, c.discountPercent ?? 0),
    type: c.type ?? 'video',
    videoCount: c.videoCount ?? 0,
    level: c.level ?? '',
    hasCertificate: c.hasCertificate ?? false,
  };
}

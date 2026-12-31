import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { TOPIC_ICONS, TOPIC_KINDS, TOPIC_SECTIONS } from '../shared/constants';
import { i18nField } from './i18n';

/** A subject of the Darshan or Health part of the site, with an optional parent (two levels). */
const topicSchema = new Schema(
  {
    section: { type: String, enum: TOPIC_SECTIONS, required: true },
    kind: { type: String, enum: TOPIC_KINDS, default: 'topic', required: true },
    parent: { type: Schema.Types.ObjectId, ref: 'Topic', default: null },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    title: { type: String, required: true, trim: true },
    summary: { type: String, default: '' },
    /** Long text with simple formatting (frontend: components/common/RichText.tsx). */
    body: { type: String, default: '' },
    /** Texts in Hindi and English (shared/utils/i18n). */
    i18n: i18nField,
    icon: { type: String, enum: [...TOPIC_ICONS, ''], default: '' },
    /** Public storage key; empty = the icon is shown. */
    image: { type: String, default: '' },
    /** Course lessons that explain this topic. Only their titles are public. */
    lessons: [{ type: Schema.Types.ObjectId, ref: 'CourseVideo' }],
    isPublished: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
);

topicSchema.index({ section: 1, isPublished: 1, sortOrder: 1 });

export type TopicAttrs = InferSchemaType<typeof topicSchema>;
export type TopicDoc = HydratedDocument<TopicAttrs>;
export const Topic = model('Topic', topicSchema);

import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { ARTICLE_KINDS } from '../shared/constants';
import { i18nField } from './i18n';

/** A teaching: a text, a free video or an audio recording, listed under one or more topics. */
const articleSchema = new Schema(
  {
    kind: { type: String, enum: ARTICLE_KINDS, default: 'article', required: true },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    title: { type: String, required: true, trim: true },
    summary: { type: String, default: '' },
    /** Long text with simple formatting (frontend: components/common/RichText.tsx). */
    body: { type: String, default: '' },
    /** Texts in Hindi and English (shared/utils/i18n). */
    i18n: i18nField,
    /** Public storage keys. */
    image: { type: String, default: '' },
    audio: { type: String, default: '' },
    /** Public video. Paid lessons belong to courses (CourseVideo), never here. */
    youtubeId: { type: String, default: '', match: /^[\w-]{6,20}$|^$/ },
    topics: { type: [{ type: Schema.Types.ObjectId, ref: 'Topic' }], required: true },
    isPublished: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
);

articleSchema.index({ topics: 1, isPublished: 1, sortOrder: 1, createdAt: 1 });

export type ArticleAttrs = InferSchemaType<typeof articleSchema>;
export type ArticleDoc = HydratedDocument<ArticleAttrs>;
export const Article = model('Article', articleSchema);

import { Router } from 'express';
import { audioField, imageField, uploadedFile, uploadFields } from '../../middleware/upload';
import { validate } from '../../middleware/validate';
import { Article, type ArticleDoc } from '../../models/Article';
import { Course } from '../../models/Course';
import { CourseVideo } from '../../models/CourseVideo';
import { Doctor } from '../../models/Doctor';
import { Event } from '../../models/Event';
import { i18nOf, TEACHING_TEXTS } from '../../models/i18n';
import { Topic, type TopicDoc } from '../../models/Topic';
import { articleFormSchema, idParamSchema, listQuerySchema, topicFormSchema, type ArticleFormInput, type ListQuery, type TopicFormInput } from '../../shared/schemas/admin';
import type { AdminArticle, AdminLesson, AdminTopic } from '../../shared/types/admin';
import { deleteStored, publicUrl, saveUpload } from '../../services/storage';
import { asyncHandler } from '../../utils/asyncHandler';
import { badRequest, conflict, notFound } from '../../utils/errors';
import { audit, createdAt, defined, paged, searchFilter, skip, slugify, uniqueSlug } from './helpers';

/** Darshan and Health topics, and the articles, videos and recordings under them. */
export const contentRouter = Router();

const invalid = (field: string, message: string) => badRequest(message, { [field]: message });

/** Fields that topics and articles share. */
const teachingFields = (input: TopicFormInput | ArticleFormInput) =>
  defined({ title: input.title, summary: input.summary, body: input.body, i18n: input.i18n ?? null, isPublished: input.isPublished, sortOrder: input.sortOrder ?? 0 });

// ---- Topics ------------------------------------------------------------------------

function toAdminTopic(t: TopicDoc, articles: number): AdminTopic {
  return {
    id: String(t._id),
    section: t.section,
    kind: t.kind,
    parentId: t.parent ? String(t.parent) : null,
    slug: t.slug,
    title: t.title,
    summary: t.summary ?? '',
    body: t.body ?? '',
    ...i18nOf(t, TEACHING_TEXTS),
    icon: t.icon ?? '',
    image: publicUrl(t.image),
    lessonIds: t.lessons.map(String),
    isPublished: t.isPublished ?? false,
    sortOrder: t.sortOrder ?? 0,
    articles,
  };
}

/** All topics: there are few, and the panel shows them as a tree. */
contentRouter.get(
  '/topics',
  asyncHandler(async (_req, res) => {
    const [topics, counts] = await Promise.all([
      Topic.find().sort({ sortOrder: 1, createdAt: 1 }),
      Article.aggregate<{ _id: unknown; n: number }>([{ $unwind: '$topics' }, { $group: { _id: '$topics', n: { $sum: 1 } } }]),
    ]);
    const count = new Map(counts.map((c) => [String(c._id), c.n]));
    res.json({ data: topics.map((t) => toAdminTopic(t, count.get(String(t._id)) ?? 0)) });
  }),
);

/** Course lessons that can be linked to a topic. */
contentRouter.get(
  '/lessons',
  asyncHandler(async (_req, res) => {
    const [courses, videos] = await Promise.all([
      Course.find({}, 'title').sort({ sortOrder: 1, createdAt: -1 }).lean(),
      CourseVideo.find({}, 'title course').sort({ sortOrder: 1, createdAt: 1 }).lean(),
    ]);
    const data: AdminLesson[] = courses.flatMap((c) =>
      videos.filter((v) => String(v.course) === String(c._id)).map((v) => ({ id: String(v._id), title: v.title, courseTitle: c.title })),
    );
    res.json({ data });
  }),
);

/** Two levels only: a parent must be a top-level topic of the same section. */
async function checkParent(input: TopicFormInput, topic: TopicDoc | null) {
  const hasChildren = topic ? await Topic.exists({ parent: topic._id }) : null;
  if (hasChildren && topic?.section !== input.section) throw invalid('section', 'This topic has sub-topics. Move them first.');
  if (!input.parentId) return;
  if (hasChildren) throw invalid('parentId', 'This topic has sub-topics, so it must stay at the top level.');
  const parent = await Topic.findById(input.parentId, 'section parent');
  if (!parent || parent.section !== input.section || parent.parent || String(parent._id) === String(topic?._id)) throw invalid('parentId', 'Choose a top-level topic of the same section');
}

async function topicSlug(input: TopicFormInput, id?: unknown) {
  const wanted = input.slug ?? slugify(input.title, 'topic');
  if (wanted === 'doctors') throw invalid('slug', 'The site uses this address already. Choose another one.');
  return uniqueSlug(Topic, wanted, id);
}

const topicFields = (input: TopicFormInput) => ({ ...teachingFields(input), ...defined({ section: input.section, kind: input.kind, parent: input.parentId, icon: input.icon, lessons: input.lessonIds }) });

const topicUpload = uploadFields([imageField('image')]);

contentRouter.post(
  '/topics',
  topicUpload,
  validate({ body: topicFormSchema }),
  asyncHandler(async (req, res) => {
    const input = req.body as TopicFormInput;
    await checkParent(input, null);
    const slug = await topicSlug(input);
    const image = uploadedFile(req, 'image');
    const key = image ? await saveUpload('public', 'topics', image, 'topic') : '';
    try {
      const topic = await Topic.create({ ...topicFields(input), slug, image: key });
      await audit(req, 'topic.create', 'Topic', topic._id, { title: topic.title });
      res.status(201).json({ data: toAdminTopic(topic, 0) });
    } catch (err) {
      await deleteStored('public', key);
      throw err;
    }
  }),
);

contentRouter.patch(
  '/topics/:id',
  topicUpload,
  validate({ params: idParamSchema, body: topicFormSchema }),
  asyncHandler(async (req, res) => {
    const input = req.body as TopicFormInput;
    const topic = await Topic.findById(req.params.id);
    if (!topic) throw notFound('Topic not found');
    await checkParent(input, topic);
    if (input.slug && input.slug !== topic.slug) topic.slug = await topicSlug(input, topic._id);
    Object.assign(topic, topicFields(input));
    const oldImage = topic.image;
    const image = uploadedFile(req, 'image');
    if (image) topic.image = await saveUpload('public', 'topics', image, 'topic');
    else if (input.removeImage) topic.image = '';
    await topic.save();
    if (oldImage !== topic.image) await deleteStored('public', oldImage);
    await audit(req, 'topic.update', 'Topic', topic._id, { title: topic.title });
    res.json({ data: toAdminTopic(topic, await Article.countDocuments({ topics: topic._id })) });
  }),
);

contentRouter.delete(
  '/topics/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const topic = await Topic.findById(req.params.id);
    if (!topic) throw notFound('Topic not found');
    if (await Topic.exists({ parent: topic._id })) throw conflict('HAS_SUBTOPICS', 'This topic has sub-topics. Delete or move them first.');
    if (await Article.exists({ topics: topic._id })) throw conflict('HAS_ARTICLES', 'This topic has articles. Delete or move them first, or unpublish the topic.');
    await topic.deleteOne();
    const unlink = [{ topics: topic._id }, { $pull: { topics: topic._id } }] as const;
    await Promise.all([Course.updateMany(...unlink), Event.updateMany(...unlink), Doctor.updateMany(...unlink)]);
    await deleteStored('public', topic.image);
    await audit(req, 'topic.delete', 'Topic', topic._id, { title: topic.title });
    res.status(204).end();
  }),
);

// ---- Articles ----------------------------------------------------------------------

function toAdminArticle(a: ArticleDoc): AdminArticle {
  return {
    id: String(a._id),
    kind: a.kind,
    slug: a.slug,
    title: a.title,
    summary: a.summary ?? '',
    body: a.body ?? '',
    ...i18nOf(a, TEACHING_TEXTS),
    image: publicUrl(a.image),
    audio: publicUrl(a.audio),
    youtubeId: a.youtubeId ?? '',
    topicIds: a.topics.map(String),
    isPublished: a.isPublished ?? false,
    sortOrder: a.sortOrder ?? 0,
    createdAt: createdAt(a),
  };
}

contentRouter.get(
  '/articles',
  validate({ query: listQuerySchema }),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as ListQuery;
    const filter = {
      ...searchFilter(q.q, ['title', 'slug', 'i18n.hi.title']),
      ...(q.status ? { isPublished: q.status === 'published' } : {}),
      ...(q.topicId ? { topics: q.topicId } : {}),
    };
    const [items, total] = await Promise.all([
      Article.find(filter).sort({ sortOrder: 1, createdAt: 1 }).skip(skip(q)).limit(q.pageSize),
      Article.countDocuments(filter),
    ]);
    res.json(paged(items.map(toAdminArticle), total, q));
  }),
);

const articleUpload = uploadFields([imageField('image'), audioField('audio')]);

/** Creates or updates an article together with its picture and recording. */
async function saveArticle(req: Parameters<typeof uploadedFile>[0], article: ArticleDoc, input: ArticleFormInput) {
  const topicIds = [...new Set(input.topicIds)];
  if ((await Topic.countDocuments({ _id: { $in: topicIds } })) !== topicIds.length) throw invalid('topicIds', 'One of the topics no longer exists');
  const image = uploadedFile(req, 'image');
  const audio = input.kind === 'audio' ? uploadedFile(req, 'audio') : undefined;
  if (input.kind === 'video' && !input.youtube) throw invalid('youtube', 'Enter a YouTube link or video ID');
  if (input.kind === 'audio' && !audio && !article.audio) throw invalid('audio', 'Please upload an MP3 or M4A file');

  const old = { image: article.image, audio: article.audio };
  Object.assign(article, teachingFields(input), { kind: input.kind, topics: topicIds, youtubeId: input.kind === 'video' ? input.youtube : '' });
  try {
    if (image) article.image = await saveUpload('public', 'articles', image, 'article');
    else if (input.removeImage) article.image = '';
    if (audio) article.audio = await saveUpload('public', 'articles', audio, 'audio');
    else if (input.kind !== 'audio') article.audio = '';
    await article.save();
  } catch (err) {
    if (article.image !== old.image) await deleteStored('public', article.image);
    if (article.audio !== old.audio) await deleteStored('public', article.audio);
    throw err;
  }
  if (old.image !== article.image) await deleteStored('public', old.image);
  if (old.audio !== article.audio) await deleteStored('public', old.audio);
}

contentRouter.post(
  '/articles',
  articleUpload,
  validate({ body: articleFormSchema }),
  asyncHandler(async (req, res) => {
    const input = req.body as ArticleFormInput;
    const article = new Article({ slug: await uniqueSlug(Article, input.slug ?? slugify(input.title, 'article')) });
    await saveArticle(req, article, input);
    await audit(req, 'article.create', 'Article', article._id, { title: article.title });
    res.status(201).json({ data: toAdminArticle(article) });
  }),
);

contentRouter.patch(
  '/articles/:id',
  articleUpload,
  validate({ params: idParamSchema, body: articleFormSchema }),
  asyncHandler(async (req, res) => {
    const input = req.body as ArticleFormInput;
    const article = await Article.findById(req.params.id);
    if (!article) throw notFound('Article not found');
    if (input.slug && input.slug !== article.slug) article.slug = await uniqueSlug(Article, input.slug, article._id);
    await saveArticle(req, article, input);
    await audit(req, 'article.update', 'Article', article._id, { title: article.title });
    res.json({ data: toAdminArticle(article) });
  }),
);

contentRouter.delete(
  '/articles/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const article = await Article.findById(req.params.id);
    if (!article) throw notFound('Article not found');
    await article.deleteOne();
    await deleteStored('public', article.image);
    await deleteStored('public', article.audio);
    await audit(req, 'article.delete', 'Article', article._id, { title: article.title });
    res.status(204).end();
  }),
);

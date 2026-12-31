import { Router } from 'express';
import type { Types } from 'mongoose';
import { z } from 'zod';
import { validate } from '../../middleware/validate';
import { Article, type ArticleDoc } from '../../models/Article';
import { Course, toCourseSummary } from '../../models/Course';
import { CourseVideo } from '../../models/CourseVideo';
import { Doctor } from '../../models/Doctor';
import { i18nOf, TEACHING_TEXTS } from '../../models/i18n';
import { Topic, type TopicDoc } from '../../models/Topic';
import { TOPIC_SECTIONS } from '../../shared/constants';
import type { ArticleDetail, ArticleSummary, TopicDetail, TopicLesson, TopicRef, TopicSection, TopicSummary } from '../../shared/types/content';
import { browserCache, cached } from '../../services/cache';
import { publicUrl } from '../../services/storage';
import { asyncHandler } from '../../utils/asyncHandler';
import { notFound } from '../../utils/errors';
import { toDoctorSummary, toEventSummary } from '../catalog/serializers';
import { bookableEvents } from '../events/bookable';

export const topicsRouter = Router();

const sectionParam = z.object({ section: z.enum(TOPIC_SECTIONS), slug: z.string().optional(), article: z.string().optional() });

const toRef = (d: { slug: string; title: string; i18n?: unknown }): TopicRef => ({ slug: d.slug, title: d.title, ...i18nOf(d, ['title']) });

function toTopicSummary(t: TopicDoc, parentSlug: string | null, articleCount: number): TopicSummary {
  return {
    id: String(t._id),
    slug: t.slug,
    kind: t.kind,
    title: t.title,
    summary: t.summary ?? '',
    ...i18nOf(t, ['title', 'summary']),
    icon: t.icon ?? '',
    image: publicUrl(t.image),
    parentSlug,
    articleCount,
  };
}

function toArticleSummary(a: ArticleDoc): ArticleSummary {
  return {
    id: String(a._id),
    slug: a.slug,
    kind: a.kind,
    title: a.title,
    summary: a.summary ?? '',
    ...i18nOf(a, ['title', 'summary']),
    image: publicUrl(a.image),
  };
}

/** Published topics of a section, in menu order. A topic whose parent is a draft counts as top level. */
function sectionTopics(section: TopicSection) {
  return cached(`topics:${section}`, async () => {
    const [topics, counts] = await Promise.all([
      Topic.find({ section, isPublished: true }, '-body').sort({ sortOrder: 1, createdAt: 1 }),
      Article.aggregate<{ _id: unknown; n: number }>([{ $match: { isPublished: true } }, { $unwind: '$topics' }, { $group: { _id: '$topics', n: { $sum: 1 } } }]),
    ]);
    const slugs = new Map(topics.map((t) => [String(t._id), t.slug]));
    const count = new Map(counts.map((c) => [String(c._id), c.n]));
    return topics.map((t) => toTopicSummary(t, slugs.get(String(t.parent)) ?? null, count.get(String(t._id)) ?? 0));
  });
}

const articlesOf = (topicId: Types.ObjectId, fields: string) => Article.find({ topics: topicId, isPublished: true }, fields).sort({ sortOrder: 1, createdAt: 1 });

/** Titles of the linked lessons, in the admin's order. Never their content: most are paid. */
async function lessonsOf(topic: TopicDoc): Promise<TopicLesson[]> {
  if (!topic.lessons.length) return [];
  const videos = await CourseVideo.find({ _id: { $in: topic.lessons }, isPublished: true }, 'kind title i18n.hi.title i18n.en.title isFree durationSec course').lean();
  const courses = await Course.find({ _id: { $in: videos.map((v) => v.course) }, isPublished: true }, 'slug title i18n').lean();
  const courseById = new Map(courses.map((c) => [String(c._id), c]));
  const byId = new Map(videos.map((v) => [String(v._id), v]));
  return topic.lessons.flatMap((id) => {
    const v = byId.get(String(id));
    const course = v && courseById.get(String(v.course));
    if (!course) return [];
    return [{ id: String(v._id), kind: v.kind ?? 'video', title: v.title, ...i18nOf(v, ['title']), durationSec: v.durationSec ?? null, isFree: v.isFree ?? false, course: toRef(course) }];
  });
}

topicsRouter.get(
  '/:section',
  browserCache(),
  validate({ params: sectionParam }),
  asyncHandler(async (req, res) => {
    res.json({ data: await sectionTopics(req.params.section as TopicSection) });
  }),
);

topicsRouter.get(
  '/:section/:slug',
  browserCache(),
  validate({ params: sectionParam }),
  asyncHandler(async (req, res) => {
    const { section, slug } = req.params as { section: TopicSection; slug: string };
    const data = await cached<TopicDetail | null>(`topic:${section}:${slug}`, async () => {
      const [topic, all] = await Promise.all([Topic.findOne({ section, slug, isPublished: true }), sectionTopics(section)]);
      const summary = all.find((t) => t.slug === slug);
      if (!topic || !summary) return null;
      const [articles, lessons, courses, events, doctors] = await Promise.all([
        articlesOf(topic._id, '-body'),
        lessonsOf(topic),
        Course.find({ topics: topic._id, isPublished: true }).sort({ sortOrder: 1, createdAt: -1 }),
        bookableEvents({ topics: topic._id }),
        Doctor.find({ topics: topic._id, isActive: true }).sort({ sortOrder: 1, createdAt: 1 }),
      ]);
      const parent = all.find((t) => t.slug === summary.parentSlug);
      return {
        topic: { ...summary, body: topic.body ?? '', ...i18nOf(topic, TEACHING_TEXTS) },
        parent: parent ? { slug: parent.slug, title: parent.title, i18n: parent.i18n } : null,
        children: all.filter((t) => t.parentSlug === slug),
        articles: articles.map(toArticleSummary),
        lessons,
        courses: courses.map(toCourseSummary),
        events: events.map(toEventSummary),
        doctors: doctors.map(toDoctorSummary),
      };
    });
    if (!data) throw notFound('Topic not found');
    res.json({ data });
  }),
);

topicsRouter.get(
  '/:section/:slug/:article',
  browserCache(),
  validate({ params: sectionParam }),
  asyncHandler(async (req, res) => {
    const { section, slug, article: articleSlug } = req.params as { section: TopicSection; slug: string; article: string };
    const data = await cached<ArticleDetail | null>(`article:${section}:${slug}:${articleSlug}`, async () => {
      const topic = await Topic.findOne({ section, slug, isPublished: true }, 'slug title i18n');
      if (!topic) return null;
      const [article, list] = await Promise.all([
        Article.findOne({ slug: articleSlug, topics: topic._id, isPublished: true }),
        articlesOf(topic._id, 'slug title i18n'),
      ]);
      if (!article) return null;
      const i = list.findIndex((a) => a.slug === article.slug);
      const near = (a: ArticleDoc | undefined) => (a ? toRef(a) : null);
      return {
        article: {
          ...toArticleSummary(article),
          body: article.body ?? '',
          ...i18nOf(article, TEACHING_TEXTS),
          youtubeId: article.youtubeId || null,
          audio: publicUrl(article.audio),
        },
        topic: toRef(topic),
        previous: near(list[i - 1]),
        next: near(list[i + 1]),
      };
    });
    if (!data) throw notFound('Article not found');
    res.json({ data });
  }),
);

import { Router, type Request } from 'express';
import { z } from 'zod';
import { Book } from '../../models/Book';
import { Course, toCourseSummary } from '../../models/Course';
import { CourseVideo } from '../../models/CourseVideo';
import { i18nOf } from '../../models/i18n';
import { getSettingsCached } from '../../models/Settings';
import { activeUser, requireUser, sessionUser } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import type { CourseDetailResponse, CourseVideo as CourseVideoDto, LessonText } from '../../shared/types/catalog';
import { NATURES } from '../../shared/constants';
import type { HomeCourses, RecommendedCourse } from '../../shared/types/course';
import { browserCache, cached } from '../../services/cache';
import { payToForCourse } from '../../services/payTo';
import { coursePurchaseStatus, hasEntitlement } from '../../services/purchases';
import { sendPrivateFile } from '../../services/storage';
import { asyncHandler } from '../../utils/asyncHandler';
import { forbidden, notFound } from '../../utils/errors';
import { toBookSummary } from '../catalog/serializers';

export const coursesRouter = Router();

const HOME_LIST_SIZE = 3;

const lessonParams = z.object({ slug: z.string(), id: z.string().regex(/^[a-f0-9]{24}$/i) });
const listQuery = z.object({ home: z.enum(['1', 'true']).optional(), recommended: z.enum(['1', 'true']).optional() });

/** A published course by slug (cached): its id, public summary and the books it is based on. */
function publishedCourse(slug = '') {
  return cached(`course:${slug}`, async () => {
    const course = await Course.findOne({ slug, isPublished: true });
    if (!course) return null;
    const books = course.books.length ? await Book.find({ _id: { $in: course.books }, isPublished: true }) : [];
    return {
      id: String(course._id),
      summary: toCourseSummary(course),
      // In the order the admin chose them.
      books: course.books.flatMap((id) => books.filter((b) => b._id.equals(id))).map(toBookSummary),
      upiId: course.upiId,
      qrImage: course.qrImage,
    };
  });
}

/** The published lessons of a course (cached), without anything user-specific and without their texts. */
function publishedVideos(courseId: string) {
  return cached(`course-videos:${courseId}`, async () => {
    const videos = await CourseVideo.find({ course: courseId, isPublished: true }, 'kind title i18n.hi.title i18n.en.title isFree durationSec youtubeId sortOrder')
      .sort({ sortOrder: 1, createdAt: 1 })
      .lean();
    return videos.map((v) => ({
      id: String(v._id),
      sortOrder: v.sortOrder ?? 0,
      kind: v.kind ?? 'video',
      title: v.title,
      texts: i18nOf(v, ['title']),
      isFree: v.isFree ?? false,
      durationSec: v.durationSec ?? null,
      youtubeId: v.youtubeId,
    }));
  });
}

/**
 * Courses and lessons for the personality test, with the results they fit. Everybody gets the same full
 * list and the browser picks from it: nobody's result is ever sent here (privacy policy).
 */
function recommendedCourses() {
  return cached<RecommendedCourse[]>('courses:recommended', async () => {
    const suggested = { recommendedFor: { $in: [...NATURES] }, isPublished: true };
    const lessons = await CourseVideo.find(suggested, 'course kind title i18n.hi.title i18n.en.title isFree durationSec recommendedFor')
      .sort({ sortOrder: 1, createdAt: 1 })
      .lean();
    const courses = await Course.find({ isPublished: true, $or: [suggested, { _id: { $in: lessons.map((l) => l.course) } }] }).sort({ sortOrder: 1, createdAt: -1 });
    return courses.map((c) => ({
      course: toCourseSummary(c),
      recommendedFor: [...(c.recommendedFor ?? [])],
      lessons: lessons
        .filter((l) => c._id.equals(l.course))
        .map((l) => ({
          id: String(l._id),
          kind: l.kind ?? 'video',
          title: l.title,
          ...i18nOf(l, ['title']),
          durationSec: l.durationSec ?? null,
          isFree: l.isFree ?? false,
          recommendedFor: l.recommendedFor ?? [],
        })),
    }));
  });
}

coursesRouter.get(
  '/',
  browserCache(),
  validate({ query: listQuery }),
  asyncHandler(async (req, res) => {
    if (req.query.home) {
      const data = await cached<HomeCourses>('courses:home', async () => {
        const [newest, popular] = await Promise.all([
          Course.find({ isPublished: true }).sort({ createdAt: -1 }).limit(HOME_LIST_SIZE),
          Course.find({ isPublished: true, popularRank: { $ne: null } }).sort({ popularRank: 1 }).limit(HOME_LIST_SIZE),
        ]);
        return { newArrivals: newest.map(toCourseSummary), popular: popular.map(toCourseSummary) };
      });
      return res.json({ data });
    }
    if (req.query.recommended) return res.json({ data: await recommendedCourses() });
    // Catalogue order on live: newest first (8, 7, 6, 5).
    const data = await cached('courses:list', async () => {
      const courses = await Course.find({ isPublished: true }).sort({ sortOrder: 1, createdAt: -1 });
      return courses.map(toCourseSummary);
    });
    res.json({ data });
  }),
);

/** course_details.php: the course and, for a logged-in user, whether they bought it. */
coursesRouter.get(
  '/:slug',
  asyncHandler(async (req, res) => {
    const course = await publishedCourse(req.params.slug);
    if (!course) throw notFound('Course not found');
    const [user, settings] = await Promise.all([activeUser(req), getSettingsCached()]);
    const data: CourseDetailResponse = {
      course: course.summary,
      books: course.books,
      payTo: payToForCourse(course, settings),
      purchase: user ? await coursePurchaseStatus(user.id, course.id) : null,
    };
    res.json({ data });
  }),
);

/**
 * get_videos.php replacement: the lessons. Every visitor sees the list; the YouTube ID is only sent for
 * free videos or to users who own the course (live sent all links to everyone: D-12). Texts and PDFs
 * follow the same rule and have their own routes below.
 */
coursesRouter.get(
  '/:slug/videos',
  asyncHandler(async (req, res) => {
    const course = await publishedCourse(req.params.slug);
    if (!course) throw notFound('Course not found');
    const user = await activeUser(req);
    // Ownership and the video list don't depend on each other: one round trip instead of two.
    const [owned, videos] = await Promise.all([
      user ? hasEntitlement(user.id, 'course', course.id) : Promise.resolve(false),
      publishedVideos(course.id),
    ]);
    const data: CourseVideoDto[] = videos.map((v, i) => {
      const canAccess = Boolean(user) && (owned || v.isFree);
      return {
        id: v.id,
        order: v.sortOrder || i + 1,
        kind: v.kind,
        title: v.title,
        ...v.texts,
        isFree: v.isFree,
        durationSec: v.durationSec,
        canAccess,
        ...(canAccess && v.kind === 'video' ? { youtubeId: v.youtubeId ?? undefined } : {}),
      };
    });
    res.json({ data });
  }),
);

/** A lesson to read, for a user who owns the course or when the lesson is free. */
async function readableLesson(req: Request, kind: 'text' | 'pdf', fields: string) {
  const { slug, id } = req.params as { slug: string; id: string };
  const course = await publishedCourse(slug);
  const lesson = course && (await CourseVideo.findOne({ _id: id, course: course.id, kind, isPublished: true }, fields));
  if (!course || !lesson) throw notFound('Lesson not found');
  if (!lesson.isFree && !(await hasEntitlement(sessionUser(req).id, 'course', course.id))) {
    throw forbidden('You have not purchased this course yet.', 'NOT_PURCHASED');
  }
  return lesson;
}

coursesRouter.get(
  '/:slug/lessons/:id',
  requireUser,
  validate({ params: lessonParams }),
  asyncHandler(async (req, res) => {
    const lesson = await readableLesson(req, 'text', 'title body i18n isFree');
    const data: LessonText = { id: String(lesson._id), title: lesson.title, body: lesson.body ?? '', ...i18nOf(lesson, ['title', 'body']) };
    res.set('Cache-Control', 'private, no-store').json({ data });
  }),
);

/** The PDF itself. `?download=1` saves it as a file. */
coursesRouter.get(
  '/:slug/lessons/:id/pdf',
  requireUser,
  validate({ params: lessonParams, query: z.object({ download: z.enum(['0', '1']).optional() }) }),
  asyncHandler(async (req, res) => {
    const lesson = await readableLesson(req, 'pdf', '+pdf title isFree');
    await sendPrivateFile(res, lesson.pdf, { download: req.query.download === '1', filename: `${lesson.title}.pdf` });
  }),
);

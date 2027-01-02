/**
 * First selection of the courses and lessons that the personality test suggests, and the English titles of
 * the lessons of those courses, from seed-data/recommendations.json (docs/14 D-49). Visible at once, so let
 * the owner read that file first. Safe to run again: whatever was chosen in the admin panel (also "none")
 * and every title that was changed or exists in English is left as it is.
 * Usage: npm run seed:recommendations
 */
import { connectDb, disconnectDb } from '../config/db';
import { env } from '../config/env';
import { Course } from '../models/Course';
import { CourseVideo } from '../models/CourseVideo';
import type { Nature } from '../shared/types/course';
import { joinLanguages, splitLanguages, type Translations } from '../shared/utils/i18n';
import originals from './seed-data/course-videos.json';
import courseData from './seed-data/courses.json';
import data from './seed-data/recommendations.json';

interface LessonDraft {
  /** Position in the original course (course-videos.json). The lesson is found by its video, wherever it is today. */
  lesson: number;
  en: string;
  recommendedFor?: Nature[];
}

export async function seedRecommendations(): Promise<{ courses: number; lessons: number; titles: number }> {
  const changed = { courses: 0, lessons: 0, titles: 0 };
  for (const [slug, recommendedFor] of Object.entries(data.courses as Record<string, Nature[]>)) {
    const res = await Course.updateOne({ slug, recommendedFor: { $exists: false } }, { $set: { recommendedFor } });
    changed.courses += res.modifiedCount;
  }
  for (const [slug, drafts] of Object.entries(data.lessons as Record<string, LessonDraft[]>)) {
    const course = await Course.findOne({ slug }, '_id');
    const legacyId = courseData.find((c) => c.slug === slug)?.legacyId;
    if (!course) continue;
    for (const draft of drafts) {
      const original = originals.find((o) => o.courseLegacyId === legacyId && o.sortOrder === draft.lesson);
      const lesson = original && (await CourseVideo.findOne({ course: course._id, youtubeId: original.youtubeId }));
      if (!lesson) continue;
      const choose = Boolean(draft.recommendedFor) && lesson.recommendedFor == null;
      if (choose) lesson.set({ recommendedFor: draft.recommendedFor });
      const texts = splitLanguages({ title: lesson.title }, lesson.i18n as Translations<'title'> | null);
      const translate = !texts.en.title && texts.hi.title === original.title.trim();
      if (translate) {
        texts.en.title = draft.en;
        const joined = joinLanguages(texts);
        lesson.set({ ...joined.base, i18n: joined.i18n });
      }
      if (!choose && !translate) continue;
      await lesson.save();
      changed.lessons += Number(choose);
      changed.titles += Number(translate);
    }
  }
  return changed;
}

if (require.main === module) {
  connectDb(env.MONGODB_URI)
    .then(seedRecommendations)
    // eslint-disable-next-line no-console
    .then((n) => console.log(`Suggestions added to ${n.courses} courses and ${n.lessons} lessons. English titles added: ${n.titles}.`))
    .catch((err: Error) => {
      // eslint-disable-next-line no-console
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => disconnectDb());
}

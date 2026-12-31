/**
 * Adds the Darshan and Health topics of docs/14 (D-34) as unpublished drafts, with draft texts in Hindi and
 * English for the owner to check. Safe to run again: a topic whose slug exists is left as it is.
 * Usage: npm run seed:topics
 */
import type { Types } from 'mongoose';
import { connectDb, disconnectDb } from '../config/db';
import { env } from '../config/env';
import { Course } from '../models/Course';
import { CourseVideo } from '../models/CourseVideo';
import { Doctor } from '../models/Doctor';
import { Event } from '../models/Event';
import { Topic } from '../models/Topic';
import type { TOPIC_ICONS } from '../shared/constants';
import type { DoctorCategory } from '../shared/types/catalog';
import type { TopicKind, TopicSection } from '../shared/types/content';
import { initDb } from './init-db';
import topics from './seed-data/topics.json';

interface SeedTopic {
  slug: string;
  section: TopicSection;
  kind: TopicKind;
  /** Slug of the parent, which comes earlier in the file. */
  parent?: string;
  icon?: (typeof TOPIC_ICONS)[number];
  i18n: { hi: { title: string; summary?: string; body?: string }; en: { title: string; summary?: string; body?: string } };
  /** Old ids of the courses shown on the page. */
  courses?: number[];
  /** Linked lessons: old course id and lesson number. */
  lessons?: [number, number][];
  /** Old ids of the programmes shown on the page. */
  events?: number[];
  /** Doctors of these categories are shown on the page. */
  doctors?: DoctorCategory[];
}

export async function seedTopics(): Promise<string[]> {
  const courses = new Map((await Course.find({ legacyId: { $ne: null } }, 'legacyId')).map((c) => [c.legacyId, c._id]));
  const added: string[] = [];
  for (const [i, t] of (topics as unknown as SeedTopic[]).entries()) {
    if (await Topic.exists({ slug: t.slug })) continue;
    const parent = t.parent ? await Topic.findOne({ slug: t.parent }, '_id') : null;
    const lessons: Types.ObjectId[] = [];
    for (const [course, number] of t.lessons ?? []) {
      const video = await CourseVideo.findOne({ course: courses.get(course), sortOrder: number }, '_id');
      if (video) lessons.push(video._id);
    }
    const topic = await Topic.create({
      slug: t.slug,
      section: t.section,
      kind: t.kind,
      parent: parent?._id ?? null,
      icon: t.icon ?? '',
      title: t.i18n.en.title,
      summary: t.i18n.en.summary ?? '',
      body: t.i18n.en.body ?? '',
      i18n: t.i18n,
      lessons,
      sortOrder: (i + 1) * 10,
      isPublished: false,
    });
    const linked = (t.courses ?? []).map((id) => courses.get(id)).filter((id) => id !== undefined);
    if (linked.length) await Course.updateMany({ _id: { $in: linked } }, { $addToSet: { topics: topic._id } });
    if (t.events) await Event.updateMany({ legacyId: { $in: t.events } }, { $addToSet: { topics: topic._id } });
    if (t.doctors) await Doctor.updateMany({ 'categories.category': { $in: t.doctors } }, { $addToSet: { topics: topic._id } });
    added.push(t.slug);
  }
  return added;
}

async function main() {
  await connectDb(env.MONGODB_URI);
  await initDb();
  const added = await seedTopics();
  // eslint-disable-next-line no-console
  console.log(added.length ? `Added ${added.length} topics as drafts: ${added.join(', ')}. Check and publish them in the admin panel.` : 'All topics exist already; nothing was changed.');
}

if (require.main === module) {
  main()
    .catch((err: Error) => {
      // eslint-disable-next-line no-console
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => disconnectDb());
}

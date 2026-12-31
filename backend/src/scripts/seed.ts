/**
 * Seeds data visible on the live site (docs/09 Part C). Safe to run again: a collection that already has
 * content is left as it is, so changes made in the admin panel are kept.
 * With LEGACY_SITE_DIR set, also copies the book PDFs from <dir>/Books_pdf into private storage.
 * Usage: npm run seed
 */
import path from 'node:path';
import { connectDb, disconnectDb } from '../config/db';
import { env } from '../config/env';
import { Book } from '../models/Book';
import { Course } from '../models/Course';
import { CourseVideo } from '../models/CourseVideo';
import { Doctor } from '../models/Doctor';
import { Event } from '../models/Event';
import { getSettings } from '../models/Settings';
import { importFile } from '../services/storage';
import { initDb } from './init-db';
import books from './seed-data/books.json';
import courseVideos from './seed-data/course-videos.json';
import courses from './seed-data/courses.json';
import doctors from './seed-data/doctors.json';
import events from './seed-data/events.json';

/**
 * The seed only fills empty collections. Once a collection has content it belongs to the admin panel: adding
 * "missing" items later would bring back whatever the admin deleted or replaced.
 * Each function returns the number of items added.
 */
const isEmpty = async (m: { exists: (filter: object) => PromiseLike<unknown> }) => !(await m.exists({}));

export async function seedCourses(): Promise<number> {
  if (!(await isEmpty(Course))) return 0;
  return (await Course.insertMany(courses.map((c) => ({ ...c, createdAt: new Date(c.createdAt), isPublished: true })))).length;
}

/** Videos captured from course_details.php (YouTube IDs, titles, order). */
export async function seedCourseVideos(): Promise<number> {
  const seeded = await Course.find({ legacyId: { $ne: null } }, 'legacyId');
  const byLegacy = new Map(seeded.map((c) => [c.legacyId, c._id]));
  let n = 0;
  if (await isEmpty(CourseVideo)) {
    const docs = courseVideos.flatMap(({ courseLegacyId, ...v }) => {
      const course = byLegacy.get(courseLegacyId);
      return course ? [{ ...v, course, isPublished: true }] : [];
    });
    n = (await CourseVideo.insertMany(docs)).length;
  }
  for (const id of byLegacy.values()) {
    const videoCount = await CourseVideo.countDocuments({ course: id, isPublished: true });
    await Course.updateOne({ _id: id }, { $set: { videoCount } }, { timestamps: false });
  }
  return n;
}

/** Books 27, 28 and 30 have no price yet: their detail pages need a login, so the price wasn't captured. */
export async function seedBooks(): Promise<number> {
  const added = (await isEmpty(Book)) ? (await Book.insertMany(books.map((b) => ({ ...b, isPublished: true })))).length : 0;
  // Copied on every run, because the old site folder may only become available later. A PDF uploaded in the
  // admin panel has a different key and stays in use.
  if (env.LEGACY_SITE_DIR) {
    for (const { legacyId, pdf } of books) {
      if (await Book.exists({ legacyId, pdf })) await importFile('private', pdf, path.join(env.LEGACY_SITE_DIR, pdf));
    }
  }
  return added;
}

export async function seedDoctors(): Promise<number> {
  if (!(await isEmpty(Doctor))) return 0;
  return (await Doctor.insertMany(doctors.map((d) => ({ ...d, isActive: true })))).length;
}

export async function seedEvents(): Promise<number> {
  if (!(await isEmpty(Event))) return 0;
  return (await Event.insertMany(events.map((e) => ({ ...e, startDate: e.startDate ? new Date(e.startDate) : null, isPublished: true })))).length;
}

async function main() {
  await connectDb(env.MONGODB_URI);
  await initDb();
  await getSettings(); // creates the default site settings
  const counts = {
    courses: await seedCourses(),
    'course videos': await seedCourseVideos(),
    books: await seedBooks(),
    doctors: await seedDoctors(),
    events: await seedEvents(),
  };
  // eslint-disable-next-line no-console
  console.log(`Added ${Object.entries(counts).map(([k, n]) => `${n} ${k}`).join(', ')}.`);
  if (Object.values(counts).includes(0)) {
    // eslint-disable-next-line no-console
    console.log('0 means there was content already; it was left as it is.');
  }
  if (!env.LEGACY_SITE_DIR) {
    // eslint-disable-next-line no-console
    console.log('LEGACY_SITE_DIR is not set: book PDFs were not copied into storage.');
  }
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

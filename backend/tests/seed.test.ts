import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { env } from '../src/config/env';
import { Book } from '../src/models/Book';
import { Course } from '../src/models/Course';
import { CourseVideo } from '../src/models/CourseVideo';
import { Doctor } from '../src/models/Doctor';
import { Event } from '../src/models/Event';
import { addPosterEvents } from '../src/scripts/import-legacy-files';
import { seedBooks, seedCourses, seedCourseVideos, seedDoctors, seedEvents } from '../src/scripts/seed';
import { resolveKey } from '../src/services/storage';
import { setupTestApp, teardownTestApp } from './helpers';

/** `npm run seed` and `npm run import:legacy` fill a new site; run again later, they must not undo the admin's work. */
const legacyDir = mkdtempSync(path.join(tmpdir(), 'sanyod-legacy-'));
const seedAll = async () => [await seedCourses(), await seedCourseVideos(), await seedBooks(), await seedDoctors(), await seedEvents()];
const pdfOf = async (slug: string) => (await Book.findOne({ slug }).select('+pdf'))?.pdf;

beforeAll(async () => {
  await setupTestApp();
});

afterAll(async () => {
  rmSync(legacyDir, { recursive: true, force: true });
  env.LEGACY_SITE_DIR = undefined;
  await teardownTestApp();
});

it('fills an empty database with the live site content', async () => {
  expect(await seedAll()).toEqual([4, 96, 4, 3, 6]);
  const courses = await Course.find().sort({ createdAt: -1 });
  expect(courses.map((c) => [c.slug, c.videoCount, c.isPublished])).toEqual([
    ['audio-book-dhairya', 0, true],
    ['emotional-command', 16, true],
    ['sampurna-swasthya-vigyan', 29, true],
    ['sankhyakarika', 51, true],
  ]);
  expect((courses[0] as unknown as { createdAt: Date }).createdAt.toISOString()).toBe('2026-02-08T05:41:19.000Z');
  expect(await CourseVideo.countDocuments({ isPublished: true })).toBe(96);
  expect(await Doctor.countDocuments({ isActive: true })).toBe(3);
  expect(await Event.countDocuments({ isPublished: true })).toBe(6);
  expect(await pdfOf('patience-in-life')).toBe('Books_pdf/bookpdf_6944e136963a3.pdf');
});

it('leaves everything the admin changed, hid or deleted as it is', async () => {
  const course = (await Course.findOne({ slug: 'emotional-command' }))!;
  await Course.updateOne({ _id: course._id }, { $set: { price: 12_300, title: 'New title', isPublished: false } });
  await Course.deleteOne({ slug: 'audio-book-dhairya' });
  // Videos reordered, renamed and one of them deleted.
  const [first, second, third] = await CourseVideo.find({ course: course._id }).sort({ sortOrder: 1 });
  await CourseVideo.updateOne({ _id: first!._id }, { $set: { sortOrder: 2, title: 'Moved to second place' } });
  await CourseVideo.updateOne({ _id: second!._id }, { $set: { sortOrder: 1, isPublished: false } });
  await CourseVideo.deleteOne({ _id: third!._id });
  await Book.updateOne({ slug: 'dhairya' }, { $set: { pricePdf: 5_000, isPublished: false } });
  await Doctor.updateOne({ slug: 'vaidya-sudarshan' }, { $set: { fee: 77_700, isActive: false } });
  await Event.updateOne({ legacyId: 1 }, { $set: { startDate: new Date('2030-01-01'), price: 100, isPublished: false } });
  await Event.deleteOne({ legacyId: 2 });

  const read = async () => {
    const lists = await Promise.all([Course, CourseVideo, Book, Doctor, Event].map((m) => (m as typeof Course).find().sort({ _id: 1 }).lean()));
    return JSON.parse(JSON.stringify(lists)) as { slug?: string; videoCount?: number }[][];
  };
  const before = await read();
  await seedAll();
  const after = await read();
  // The number of published videos is worked out again: 16 less one hidden and one deleted.
  expect(after[0]!.find((c) => c.slug === 'emotional-command')?.videoCount).toBe(14);
  before[0]!.find((c) => c.slug === 'emotional-command')!.videoCount = 14;
  expect(after).toEqual(before);
});

it('still copies book PDFs when the old site folder becomes available, but not over a new upload', async () => {
  mkdirSync(path.join(legacyDir, 'Books_pdf'));
  for (const n of ['6944e136963a3', '69494cf552dde']) writeFileSync(path.join(legacyDir, `Books_pdf/bookpdf_${n}.pdf`), `old ${n}`);
  env.LEGACY_SITE_DIR = legacyDir;
  await Book.updateOne({ slug: 'dhairya' }, { $set: { pdf: 'books/new-edition.pdf' } });
  await seedBooks();
  expect(readFileSync(resolveKey('private', 'Books_pdf/bookpdf_6944e136963a3.pdf'), 'utf8')).toBe('old 6944e136963a3');
  expect(await pdfOf('dhairya')).toBe('books/new-edition.pdf');
});

it('adds the poster programmes once, as drafts, and keeps later edits', async () => {
  await addPosterEvents();
  const slug = 'poster-laghu-gurukulam-delhi-2026';
  expect(await Event.findOne({ slug })).toMatchObject({ price: 0, isPublished: false, ctaLabel: 'Book Now' });
  await Event.updateOne({ slug }, { $set: { price: 50_000, startDate: new Date('2030-02-01'), isPublished: true } });
  await addPosterEvents();
  const kept = await Event.findOne({ slug });
  expect(kept).toMatchObject({ price: 50_000, isPublished: true });
  expect(kept?.startDate?.getUTCFullYear()).toBe(2030);
});

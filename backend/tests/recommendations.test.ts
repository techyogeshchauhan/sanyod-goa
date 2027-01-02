import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { Admin } from '../src/models/Admin';
import { Course } from '../src/models/Course';
import { CourseVideo } from '../src/models/CourseVideo';
import { seedCourses, seedCourseVideos } from '../src/scripts/seed';
import originals from '../src/scripts/seed-data/course-videos.json';
import data from '../src/scripts/seed-data/recommendations.json';
import { seedRecommendations } from '../src/scripts/seed-recommendations';
import { NATURES } from '../src/shared/constants';
import type { AdminCourse, AdminVideo } from '../src/shared/types/admin';
import type { CourseSummary, RecommendedCourse } from '../src/shared/types/course';
import { hashPassword } from '../src/utils/passwords';
import { csrfAgent, setupTestApp, teardownTestApp } from './helpers';

// Courses and lessons that the personality test suggests.

let app: Express;
let admin: Awaited<ReturnType<typeof csrfAgent>>;
const recommended = async () => (await request(app).get('/api/courses?recommended=1').expect(200)).body.data as RecommendedCourse[];
const courseId = async (slug: string) => String((await Course.findOne({ slug }).orFail())._id);
function patch(url: string, fields: Record<string, unknown>) {
  let r = admin.agent.patch(`/api/admin${url}`).set('x-csrf-token', admin.token);
  for (const [k, v] of Object.entries(fields)) r = r.field(k, typeof v === 'string' ? v : JSON.stringify(v));
  return r;
}

beforeAll(async () => {
  app = await setupTestApp();
  await Admin.create({ username: 'editor', passwordHash: await hashPassword('editor-pass-1'), role: 'admin' });
  admin = await csrfAgent(app);
  await admin.post('/api/admin/auth/login', { username: 'editor', password: 'editor-pass-1' }).expect(200);
});
beforeEach(async () => {
  await Promise.all([Course.deleteMany({}), CourseVideo.deleteMany({})]);
  await seedCourses();
  await seedCourseVideos();
});
afterAll(() => teardownTestApp());

it('is empty until something is chosen, and offers something for every result afterwards', async () => {
  expect(await recommended()).toEqual([]);
  expect(await seedRecommendations()).toEqual({ courses: 3, lessons: 18, titles: 45 });
  const list = await recommended();
  expect(list.map((c) => c.course.slug)).toEqual(['emotional-command', 'sampurna-swasthya-vigyan', 'sankhyakarika']);
  for (const nature of NATURES) {
    expect(list.some((c) => c.recommendedFor.includes(nature)), nature).toBe(true);
    expect(list.flatMap((c) => c.lessons).filter((l) => l.recommendedFor.includes(nature)).length, nature).toBeGreaterThan(1);
  }
  const health = list.find((c) => c.course.slug === 'sampurna-swasthya-vigyan')!;
  expect(health.lessons.map((l) => l.title)).toEqual([
    'Basic principles of Ayurveda: Vata', 'Basic principles of Ayurveda: Pitta', 'Basic principles of Ayurveda: Kapha', 'Joint pain', 'Digestive problems', 'Cough problems', 'Skin diseases',
  ]);
  expect(health.lessons[0]).toMatchObject({ i18n: { hi: { title: 'सम्पूर्ण स्वास्थ्य विज्ञान कोर्स 3 आयुर्वेद का मूल सिद्धांत (वात)' } }, recommendedFor: ['vata'], isFree: false });
});

it('never sends what a lesson contains', async () => {
  await seedRecommendations();
  await CourseVideo.updateMany({}, { $set: { body: 'Paid text' } });
  const text = JSON.stringify(await recommended());
  for (const v of originals) expect(text).not.toContain(v.youtubeId);
  expect(text).not.toContain('Paid text');
  // The normal course list stays as it is.
  const normal = (await request(app).get('/api/courses').expect(200)).body.data as CourseSummary[];
  expect(normal).toHaveLength(4);
  expect(JSON.stringify(normal)).not.toContain('recommendedFor');
});

it('leaves out unpublished lessons and courses', async () => {
  await seedRecommendations();
  await CourseVideo.updateOne({ title: 'Joint pain' }, { $set: { isPublished: false } });
  await Course.updateOne({ slug: 'sankhyakarika' }, { $set: { isPublished: false } });
  const list = await recommended();
  expect(list.map((c) => c.course.slug)).toEqual(['emotional-command', 'sampurna-swasthya-vigyan']);
  expect(list.flatMap((c) => c.lessons.map((l) => l.title))).not.toContain('Joint pain');
  // A course that is not chosen itself is there because of its lessons.
  await Course.updateOne({ slug: 'emotional-command' }, { $set: { recommendedFor: [] } });
  expect((await recommended())[0]).toMatchObject({ course: { slug: 'emotional-command' }, recommendedFor: [] });
});

it('the script changes nothing the second time and keeps the choices of the admin', async () => {
  const id = await courseId('emotional-command');
  await patch(`/courses/${id}`, { title: 'Emotional Command', price: '199', isPublished: 'true', recommendedFor: [] }).expect(200);
  const [first, second] = await CourseVideo.find({ course: id }).sort({ sortOrder: 1 });
  const lesson = { kind: 'video', youtube: first!.youtubeId, isPublished: 'true' };
  await patch(`/videos/${String(first!._id)}`, { ...lesson, title: 'मेरा अपना शीर्षक', recommendedFor: ['sattva'] }).expect(200);
  // The lessons were put in another order since.
  await CourseVideo.updateOne({ _id: second!._id }, { $set: { sortOrder: 99 } });

  expect(await seedRecommendations()).toEqual({ courses: 2, lessons: 17, titles: 44 });
  expect(await seedRecommendations()).toEqual({ courses: 0, lessons: 0, titles: 0 });
  expect((await Course.findById(id).orFail()).recommendedFor).toHaveLength(0);
  expect(await CourseVideo.findById(first!._id)).toMatchObject({ title: 'मेरा अपना शीर्षक', recommendedFor: ['sattva'] });
  expect(await CourseVideo.findById(second!._id)).toMatchObject({ title: 'Control of desire and anger', recommendedFor: ['rajas'] });
});

it('the admin chooses, changes and clears them; a form without the field keeps them', async () => {
  const id = await courseId('sankhyakarika');
  const course = { title: 'Sankhyakarika', price: '199', isPublished: 'true' };
  const saved = async (fields: Record<string, unknown>) => ((await patch(`/courses/${id}`, { ...course, ...fields }).expect(200)).body.data as AdminCourse).recommendedFor;
  expect(await saved({ recommendedFor: ['sattva', 'kapha', 'sattva'] })).toEqual(['sattva', 'kapha']);
  expect(await saved({})).toEqual(['sattva', 'kapha']);
  expect((await recommended())[0]).toMatchObject({ course: { slug: 'sankhyakarika' }, recommendedFor: ['sattva', 'kapha'], lessons: [] });
  expect(await saved({ recommendedFor: [] })).toEqual([]);
  expect(await recommended()).toEqual([]);
  const refused = await patch(`/courses/${id}`, { ...course, recommendedFor: ['luck'] }).expect(400);
  expect(Object.keys(refused.body.error.fields)).toEqual(['recommendedFor.0']);

  const [video] = await CourseVideo.find({ course: id }).sort({ sortOrder: 1 });
  const lesson = { kind: 'video', title: 'L', youtube: video!.youtubeId, isPublished: 'true' };
  const savedLesson = async (fields: Record<string, unknown>) => ((await patch(`/videos/${String(video!._id)}`, { ...lesson, ...fields }).expect(200)).body.data as AdminVideo).recommendedFor;
  expect(await savedLesson({ recommendedFor: ['rajas'] })).toEqual(['rajas']);
  expect(await savedLesson({})).toEqual(['rajas']);
  expect((await recommended())[0]).toMatchObject({ recommendedFor: [], lessons: [{ title: 'L', recommendedFor: ['rajas'] }] });
  expect(await savedLesson({ recommendedFor: [] })).toEqual([]);
});

it('the first selection names only lessons that exist', () => {
  const count = { 'sampurna-swasthya-vigyan': 29, 'emotional-command': 16 };
  for (const [slug, lessons] of Object.entries(data.lessons)) {
    expect(lessons.map((l) => l.lesson)).toEqual(Array.from({ length: count[slug as keyof typeof count] }, (_, i) => i + 1));
    expect(lessons.every((l) => l.en.trim() && !/[\u0900-\u097F]/.test(l.en))).toBe(true);
  }
});

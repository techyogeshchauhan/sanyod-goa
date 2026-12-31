import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Admin } from '../src/models/Admin';
import { Article } from '../src/models/Article';
import { Course } from '../src/models/Course';
import { CourseVideo } from '../src/models/CourseVideo';
import { Doctor } from '../src/models/Doctor';
import { Event } from '../src/models/Event';
import { Topic } from '../src/models/Topic';
import { decodeTitles } from '../src/scripts/init-db';
import { seedCourses, seedCourseVideos, seedDoctors, seedEvents } from '../src/scripts/seed';
import { seedTopics } from '../src/scripts/seed-topics';
import type { ArticleDetail, TopicDetail, TopicSummary } from '../src/shared/types/content';
import type { AdminArticle, AdminTopic } from '../src/shared/types/admin';
import { hashPassword } from '../src/utils/passwords';
import { csrfAgent, setupTestApp, teardownTestApp } from './helpers';

// Darshan and Health topics and the teachings under them.

let app: Express;
let admin: Awaited<ReturnType<typeof csrfAgent>>;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
type Files = Record<string, [Buffer, string, string]>;

function form(method: 'post' | 'patch', url: string, fields: Record<string, unknown>, files: Files = {}) {
  let r = admin.agent[method](`/api/admin${url}`).set('x-csrf-token', admin.token);
  for (const [k, v] of Object.entries(fields)) r = r.field(k, typeof v === 'string' ? v : JSON.stringify(v));
  for (const [k, [buf, filename, contentType]] of Object.entries(files)) r = r.attach(k, buf, { filename, contentType });
  return r;
}
const TOPIC = { section: 'darshan', kind: 'topic', isPublished: 'true' };
const topic = async (fields: Record<string, unknown>) => (await form('post', '/topics', { ...TOPIC, ...fields }).expect(201)).body.data as AdminTopic;
const article = async (fields: Record<string, unknown>, files?: Files) => (await form('post', '/articles', { kind: 'article', isPublished: 'true', ...fields }, files).expect(201)).body.data as AdminArticle;
const list = async (section = 'darshan') => (await request(app).get(`/api/topics/${section}`).expect(200)).body.data as TopicSummary[];
const page = async (slug: string, section = 'darshan') => (await request(app).get(`/api/topics/${section}/${slug}`).expect(200)).body.data as TopicDetail;

beforeAll(async () => {
  app = await setupTestApp();
  await Admin.create({ username: 'editor', passwordHash: await hashPassword('editor-pass-1'), role: 'admin' });
  admin = await csrfAgent(app);
  await admin.post('/api/admin/auth/login', { username: 'editor', password: 'editor-pass-1' }).expect(200);
  await seedCourses();
  await Promise.all([seedCourseVideos(), seedDoctors(), seedEvents()]);
});
afterAll(async () => {
  await teardownTestApp();
});

describe('topics', () => {
  it('shows published topics with their sub-topics, in order and in both languages', async () => {
    const bodies = await topic({ title: 'Three bodies', sortOrder: '2', i18n: { hi: { title: 'तीन शरीर', summary: 'स्थूल, सूक्ष्म, कारण' }, en: { title: 'Three bodies' } } });
    await topic({ title: 'Gyanamrit', kind: 'series', sortOrder: '1' });
    await topic({ title: 'Subtle body', parentId: bodies.id, body: 'Long text' });
    await topic({ title: 'Draft', isPublished: 'false' });
    await topic({ title: 'Mental health', section: 'health' });

    expect((await list()).map((t) => [t.slug, t.parentSlug])).toEqual([['subtle-body', 'three-bodies'], ['gyanamrit', null], ['three-bodies', null]]);
    expect((await list('health')).map((t) => t.slug)).toEqual(['mental-health']);
    expect((await list()).find((t) => t.slug === 'three-bodies')).toMatchObject({ i18n: { hi: { title: 'तीन शरीर', summary: 'स्थूल, सूक्ष्म, कारण' } } });
    // The long text is sent on the topic's own page only.
    expect(JSON.stringify(await list())).not.toContain('Long text');
    const sub = await page('subtle-body');
    expect(sub).toMatchObject({ topic: { body: 'Long text' }, parent: { slug: 'three-bodies' }, children: [] });
    expect((await page('three-bodies')).children.map((t) => t.slug)).toEqual(['subtle-body']);

    await request(app).get('/api/topics/darshan/draft').expect(404);
    await request(app).get('/api/topics/health/three-bodies').expect(404);
    await request(app).get('/api/topics/other').expect(400);
  });

  it('allows two levels only, within one section', async () => {
    const all = (await admin.agent.get('/api/admin/topics').expect(200)).body.data as AdminTopic[];
    const id = (slug: string) => all.find((t) => t.slug === slug)!.id;
    const refused = async (fields: Record<string, unknown>, field: string, edit?: string) => {
      const res = await form(edit ? 'patch' : 'post', edit ? `/topics/${id(edit)}` : '/topics', { ...TOPIC, title: 'X', ...fields }).expect(400);
      expect(res.body.error.fields).toHaveProperty(field);
    };
    await refused({ parentId: id('subtle-body') }, 'parentId'); // third level
    await refused({ parentId: id('mental-health') }, 'parentId'); // other section
    await refused({ parentId: id('gyanamrit') }, 'parentId', 'three-bodies'); // has sub-topics
    await refused({ section: 'health' }, 'section', 'three-bodies');
    await refused({ parentId: id('gyanamrit') }, 'parentId', 'gyanamrit'); // itself
    await refused({ slug: 'doctors', section: 'health' }, 'slug'); // /health/doctors/…
    await admin.agent.delete(`/api/admin/topics/${id('three-bodies')}`).set('x-csrf-token', admin.token).expect(409);
  });

  it('keeps a sub-topic reachable when its parent becomes a draft', async () => {
    const parent = (await Topic.findOne({ slug: 'three-bodies' }))!;
    await form('patch', `/topics/${String(parent._id)}`, { ...TOPIC, title: 'Three bodies', isPublished: 'false' }).expect(200);
    expect((await list()).find((t) => t.slug === 'subtle-body')?.parentSlug).toBeNull();
    expect((await page('subtle-body')).parent).toBeNull();
  });

  it('lists linked courses, and linked lessons without their videos', async () => {
    const course = (await Course.findOne({ slug: 'sankhyakarika' }))!;
    const [first, second] = await CourseVideo.find({ course: course._id }).sort({ sortOrder: 1 });
    const t = await topic({ title: 'Suffering', lessonIds: [String(second!._id), String(first!._id)] });
    await form('patch', `/courses/${String(course._id)}`, { title: course.title, price: '499', isPublished: 'true', topicIds: [t.id] }).expect(200);
    const data = await page('suffering');
    expect(data.courses.map((c) => c.slug)).toEqual(['sankhyakarika']);
    expect(data.lessons.map((l) => [l.id, l.course.slug])).toEqual([[String(second!._id), 'sankhyakarika'], [String(first!._id), 'sankhyakarika']]);
    expect(JSON.stringify(data)).not.toContain(first!.youtubeId);

    // Saving the course form without the topics field leaves them; an unpublished course and its lessons disappear.
    await form('patch', `/courses/${String(course._id)}`, { title: course.title, price: '499', isPublished: 'false' }).expect(200);
    expect(await page('suffering')).toMatchObject({ courses: [], lessons: [] });
    await form('patch', `/courses/${String(course._id)}`, { title: course.title, price: '499', isPublished: 'true' }).expect(200);
    expect((await page('suffering')).courses).toHaveLength(1);

    await admin.agent.delete(`/api/admin/topics/${t.id}`).set('x-csrf-token', admin.token).expect(204);
    expect((await Course.findById(course._id))!.topics).toHaveLength(0);
  });
});

describe('articles', () => {
  it('appears under each of its topics, with the previous and next one', async () => {
    const a = await topic({ title: 'Karma' });
    const b = await topic({ title: 'Dharma' });
    await article({ title: 'One', topicIds: [a.id], sortOrder: '1', body: '## Heading' });
    const two = await article({ title: 'Two', topicIds: [a.id, b.id], sortOrder: '2' });
    await article({ title: 'Three', topicIds: [a.id], sortOrder: '3', isPublished: 'false' });

    expect((await page('karma')).articles.map((x) => x.slug)).toEqual(['one', 'two']);
    expect((await page('dharma')).articles.map((x) => x.slug)).toEqual(['two']);
    expect((await list()).find((t) => t.slug === 'karma')?.articleCount).toBe(2);
    const read = (await request(app).get('/api/topics/darshan/karma/one').expect(200)).body.data as ArticleDetail;
    expect(read).toMatchObject({ article: { body: '## Heading', youtubeId: null, audio: null }, topic: { slug: 'karma' }, previous: null, next: { slug: 'two' } });
    await request(app).get('/api/topics/darshan/dharma/one').expect(404);
    await request(app).get('/api/topics/darshan/karma/three').expect(404);

    const filtered = await admin.agent.get(`/api/admin/articles?topicId=${b.id}`).expect(200);
    expect(filtered.body.data.map((x: AdminArticle) => x.id)).toEqual([two.id]);
    await admin.agent.delete(`/api/admin/topics/${b.id}`).set('x-csrf-token', admin.token).expect(409);
  });

  it('needs a topic, a video link for a video and a file for a recording', async () => {
    const t = (await Topic.findOne({ slug: 'karma' }))!;
    const topicIds = [String(t._id)];
    const mp3: Files = { audio: [Buffer.from('ID3 sound'), 'talk.mp3', 'audio/mpeg'] };
    const field = async (fields: Record<string, unknown>, files?: Files) =>
      Object.keys((await form('post', '/articles', { title: 'Talk', kind: 'article', topicIds, ...fields }, files).expect(400)).body.error.fields);
    expect(await field({ topicIds: [] })).toEqual(['topicIds']);
    expect(await field({ topicIds: ['a'.repeat(24)] })).toEqual(['topicIds']);
    expect(await field({ kind: 'video' })).toEqual(['youtube']);
    expect(await field({ kind: 'audio' })).toEqual(['audio']);
    expect(await field({ kind: 'audio' }, { audio: [Buffer.from('x'), 'a.pdf', 'application/pdf'] })).toEqual(['audio']);

    const video = await article({ title: 'Talk', kind: 'video', topicIds, youtube: 'https://youtu.be/LhBCWYRiXLo' });
    expect(video.youtubeId).toBe('LhBCWYRiXLo');
    // Turned into a recording with a picture: the video goes, the files are served.
    const res = await form('patch', `/articles/${video.id}`, { title: 'Talk', kind: 'audio', topicIds, isPublished: 'true' }, { ...mp3, image: [PNG, 'a.png', 'image/png'] }).expect(200);
    const saved = res.body.data as AdminArticle;
    expect(saved.youtubeId).toBe('');
    const sound = await request(app).get(saved.audio!).expect(200);
    expect(sound.headers['content-type']).toContain('audio/mpeg');
    await request(app).get(saved.image!).expect(200);
    // Back to a text without a picture: both files are deleted.
    const text = await form('patch', `/articles/${video.id}`, { title: 'Talk', kind: 'article', topicIds, removeImage: 'true' }).expect(200);
    expect(text.body.data).toMatchObject({ audio: null, image: null });
    await request(app).get(saved.audio!).expect(404);
    await request(app).get(saved.image!).expect(404);
  });
});

describe('npm run seed:topics', () => {
  it('adds the missing topics as drafts and never changes existing ones', async () => {
    await Topic.deleteMany({});
    await Article.deleteMany({});
    await Topic.create({ section: 'darshan', slug: 'anger', title: 'My own text', isPublished: true });
    const added = await seedTopics();
    expect(added).toContain('three-bodies');
    expect(added).not.toContain('anger');
    expect(await Topic.findOne({ slug: 'anger' })).toMatchObject({ title: 'My own text', isPublished: true });
    expect(await Topic.countDocuments({ slug: { $in: added }, isPublished: true })).toBe(0);

    const subtle = (await Topic.findOne({ slug: 'sukshma-sharir' }).populate<{ parent: { slug: string } }>('parent', 'slug'))!;
    expect(subtle.parent.slug).toBe('three-bodies');
    const lessons = await CourseVideo.find({ _id: { $in: subtle.lessons } }).sort({ sortOrder: 1 });
    expect(lessons.map((l) => l.sortOrder)).toEqual([34, 35, 37]);
    expect((await Course.findOne({ slug: 'sankhyakarika' }))!.topics.map(String)).toContain(String(subtle._id));

    // Health topics: programmes, and doctors by their category.
    const mental = (await Topic.findOne({ slug: 'mental-health' }))!;
    expect(mental).toMatchObject({ section: 'health', parent: null });
    expect((await Event.find({ topics: mental._id }).sort({ legacyId: 1 })).map((e) => e.legacyId)).toEqual([1, 3, 5, 6]);
    expect((await Doctor.find({ topics: mental._id })).map((d) => d.slug)).toEqual(['suharidia-sharma']);
    expect(await Topic.countDocuments({ parent: (await Topic.findOne({ slug: 'physical-health' }))!._id })).toBe(3);

    await Topic.deleteOne({ slug: 'greed' });
    expect(await seedTopics()).toEqual(['greed']);
  });

  it('has the same texts in both languages for every topic', async () => {
    for (const t of await Topic.find({ slug: { $ne: 'anger' } })) {
      const texts = t.i18n as Record<'hi' | 'en', Record<string, string>>;
      expect(Object.keys(texts.hi), t.slug).toEqual(Object.keys(texts.en));
      expect(texts.hi.title).toMatch(/[\u0900-\u097F]/);
    }
  });
});

it('db:init corrects lesson titles with HTML codes from the old site', async () => {
  const course = (await Course.findOne({ slug: 'sankhyakarika' }))!;
  const raw = '&quot;मन&quot; 28 &amp; 29';
  const v = await CourseVideo.create({ course: course._id, title: raw, youtubeId: 'LhBCWYRiXLo', i18n: { hi: { title: raw } } });
  expect(await decodeTitles()).toBe(1);
  expect(await CourseVideo.findById(v._id)).toMatchObject({ title: '"मन" 28 & 29', i18n: { hi: { title: '"मन" 28 & 29' } } });
  expect(await decodeTitles()).toBe(0);
});

import { existsSync } from 'node:fs';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Admin } from '../src/models/Admin';
import { Book } from '../src/models/Book';
import { Course } from '../src/models/Course';
import { CourseVideo } from '../src/models/CourseVideo';
import { getSettings } from '../src/models/Settings';
import { Topic } from '../src/models/Topic';
import { seedBooks } from '../src/scripts/seed';
import { resolveKey } from '../src/services/storage';
import { CSRF_HEADER_NAME } from '../src/shared/constants';
import { hashPassword } from '../src/utils/passwords';
import { csrfAgent, setupTestApp, teardownTestApp } from './helpers';

/** Text and PDF lessons follow the rule of paid videos: only buyers get the content (D-37). */
let app: Express;
type Client = Awaited<ReturnType<typeof csrfAgent>>;
let admin: Client;
let buyer: Client;
let other: Client;
let courseId: string;
let bookIds: string[];
const ids = {} as Record<'text' | 'pdf' | 'free' | 'video', string>;

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const PDF = Buffer.from('%PDF-1.4\nsecret pages\n%%EOF');
const SLUG = 'book-of-calm';
const SECRET = 'The hidden teaching';

type Fields = Record<string, string>;
function form(method: 'post' | 'patch', path: string, fields: Fields, files: Record<string, [Buffer, string, string]> = {}) {
  const req = admin.agent[method](`/api/admin${path}`).set(CSRF_HEADER_NAME, admin.token).field(fields);
  for (const [name, [data, filename, contentType]] of Object.entries(files)) req.attach(name, data, { filename, contentType });
  return req;
}
const remove = (path: string) => admin.agent.delete(`/api/admin${path}`).set(CSRF_HEADER_NAME, admin.token);
const lessonPdf = async (id: string) => (await CourseVideo.findById(id).select('+pdf'))?.pdf;
const pdfFile: Record<string, [Buffer, string, string]> = { pdf: [PDF, 'lesson.pdf', 'application/pdf'] };

async function customer(email: string) {
  const c = await csrfAgent(app);
  await c.post('/api/auth/register', { name: 'Reader One', email, password: 'secret123' }).expect(200);
  await c.post('/api/auth/login', { email, password: 'secret123' }).expect(200);
  return c;
}

beforeAll(async () => {
  app = await setupTestApp();
  await seedBooks();
  bookIds = (await Book.find().sort({ sortOrder: 1, createdAt: -1 }).limit(2)).map((b) => String(b._id));
  await Admin.create({ username: 'boss', passwordHash: await hashPassword('admin-pass-1'), role: 'superadmin' });
  await (await getSettings()).updateOne({ upiIdDefault: 'test@upi' });
  admin = await csrfAgent(app);
  await admin.post('/api/admin/auth/login', { username: 'boss', password: 'admin-pass-1' }).expect(200);
  [buyer, other] = [await customer('buyer@example.com'), await customer('other@example.com')];

  const res = await form('post', '/courses', { title: 'Book of calm', price: '300', type: 'book', bookIds: JSON.stringify(bookIds) }, { image: [PNG, 'c.png', 'image/png'] }).expect(201);
  courseId = res.body.data.id;
  const add = (fields: Fields, files = {}) => form('post', `/courses/${courseId}/videos`, fields, files);
  const i18n = JSON.stringify({ hi: { title: 'पाठ', body: `छिपी शिक्षा ${SECRET}` }, en: { title: 'Reading', body: SECRET } });
  ids.text = (await add({ kind: 'text', title: 'Reading', body: SECRET, i18n }).expect(201)).body.data.id;
  ids.pdf = (await add({ kind: 'pdf', title: 'Workbook' }, pdfFile).expect(201)).body.data.id;
  ids.free = (await add({ kind: 'text', title: 'Welcome', body: 'Hello', isFree: 'true' }).expect(201)).body.data.id;
  ids.video = (await add({ kind: 'video', title: 'Talk', youtube: 'https://youtu.be/Aye-26h2v4s' }).expect(201)).body.data.id;
});

afterAll(async () => {
  await teardownTestApp();
});

const read = (c: Client, id: string | undefined, end = '') => c.agent.get(`/api/courses/${SLUG}/lessons/${id}${end}`);

describe('reading lessons', () => {
  it('lists every kind, with its content only behind the lesson itself', async () => {
    const res = await request(app).get(`/api/courses/${SLUG}/videos`).expect(200);
    expect(res.body.data.map((l: { kind: string; title: string }) => [l.kind, l.title])).toEqual([['text', 'Reading'], ['pdf', 'Workbook'], ['text', 'Welcome'], ['video', 'Talk']]);
    expect(res.body.data[0].i18n).toEqual({ hi: { title: 'पाठ' }, en: { title: 'Reading' } });
    const topic = await Topic.create({ section: 'darshan', slug: 'calm', title: 'Calm', isPublished: true, lessons: [ids.text, ids.pdf] });
    const page = await request(app).get('/api/topics/darshan/calm').expect(200);
    expect(page.body.data.lessons.map((l: { kind: string }) => l.kind)).toEqual(['text', 'pdf']);
    for (const answer of [res.text, page.text, (await buyer.agent.get(`/api/courses/${SLUG}/videos`)).text]) {
      expect(answer).not.toMatch(/hidden teaching|lessons\/lesson_|Aye-26h2v4s/);
    }
    await topic.deleteOne();
    expect((await request(app).get(`/api/courses/${SLUG}`).expect(200)).body.data.course).toMatchObject({ type: 'book', videoCount: 4 });
  });

  it('keeps paid texts and PDFs from people who have not bought the course', async () => {
    for (const [id, end] of [[ids.text, ''], [ids.pdf, '/pdf'], [ids.pdf, '/pdf?download=1']] as const) {
      await request(app).get(`/api/courses/${SLUG}/lessons/${id}${end}`).expect(401);
      const res = await read(other, id, end).expect(403);
      expect(res.body.error.code).toBe('NOT_PURCHASED');
    }
    expect((await read(other, ids.free).expect(200)).body.data.body).toBe('Hello');
  });

  it('opens them for a buyer', async () => {
    const paid = await buyer.agent
      .post('/api/payments')
      .set(CSRF_HEADER_NAME, buyer.token)
      .field({ itemType: 'course', itemSlug: SLUG, paymentMethod: 'upi', upiTransactionId: 'LESSON000001' })
      .attach('screenshot', PNG, { filename: 'paid.png', contentType: 'image/png' })
      .expect(201);
    await read(buyer, ids.text).expect(403); // not before the approval
    await admin.post(`/api/admin/payments/${paid.body.data.payment.id}/approve`).expect(200);

    const text = await read(buyer, ids.text).expect(200);
    expect(text.body.data).toMatchObject({ title: 'Reading', body: SECRET, i18n: { hi: { title: 'पाठ' } } });
    expect(text.headers['cache-control']).toBe('private, no-store');
    const pdf = await read(buyer, ids.pdf, '/pdf').expect(200);
    expect([pdf.headers['content-type'], pdf.headers['content-disposition']?.split(';')[0], pdf.body.toString()]).toEqual(['application/pdf', 'inline', PDF.toString()]);
    expect((await read(buyer, ids.pdf, '/pdf?download=1').expect(200)).headers['content-disposition']).toMatch(/^attachment; filename="Workbook\.pdf"/);
  });

  it('only serves a lesson as what it is, under its own course, while it is published', async () => {
    await read(buyer, ids.pdf).expect(404);
    await read(buyer, ids.video).expect(404);
    await read(buyer, ids.text, '/pdf').expect(404);
    await read(buyer, 'nonsense').expect(400);
    const second = await Course.create({ slug: 'second', title: 'Second', image: '/x.png', price: 100 });
    await buyer.agent.get(`/api/courses/second/lessons/${ids.free}`).expect(404);
    await second.deleteOne();
    await form('patch', `/videos/${ids.free}`, { kind: 'text', title: 'Welcome', body: 'Hello', isFree: 'true', isPublished: 'false' }).expect(200);
    await read(buyer, ids.free).expect(404);
  });
});

describe('editing lessons', () => {
  it('asks for the content each kind needs', async () => {
    const missing = async (fields: Fields, files = {}) => Object.keys((await form('post', `/courses/${courseId}/videos`, { title: 'X', ...fields }, files).expect(400)).body.error.fields);
    expect(await missing({ kind: 'video' })).toEqual(['youtube']);
    expect(await missing({ kind: 'text', body: '  ' })).toEqual(['body']);
    expect(await missing({ kind: 'pdf' })).toEqual(['pdf']);
    expect(await missing({ kind: 'pdf' }, { pdf: [PNG, 'a.png', 'image/png'] })).toEqual(['pdf']);
  });

  it('keeps the PDF on a normal save, replaces it on upload and removes it with its lesson', async () => {
    const made = await form('post', `/courses/${courseId}/videos`, { kind: 'pdf', title: 'Notes' }, pdfFile).expect(201);
    const id = made.body.data.id as string;
    expect(made.body.data).toMatchObject({ kind: 'pdf', hasPdf: true, youtubeId: '' });
    const first = (await lessonPdf(id))!;
    await form('patch', `/videos/${id}`, { kind: 'pdf', title: 'Notes 2' }).expect(200);
    expect(await lessonPdf(id)).toBe(first);
    await form('patch', `/videos/${id}`, { kind: 'pdf', title: 'Notes 2' }, pdfFile).expect(200);
    const second = (await lessonPdf(id))!;
    expect([existsSync(resolveKey('private', first)), existsSync(resolveKey('private', second))]).toEqual([false, true]);
    // Turned into a text: the file goes too.
    const text = await form('patch', `/videos/${id}`, { kind: 'text', title: 'Notes 3', body: 'Now a text' }).expect(200);
    expect(text.body.data).toMatchObject({ kind: 'text', hasPdf: false, body: 'Now a text' });
    expect(existsSync(resolveKey('private', second))).toBe(false);
    // And into a video: the text, in both languages, goes.
    const i18n = JSON.stringify({ hi: { title: 'वीडियो', body: 'पुराना' }, en: { title: 'Clip', body: 'old' } });
    const video = await form('patch', `/videos/${id}`, { kind: 'video', title: 'Clip', body: 'old', i18n, youtube: 'Aye-26h2v4s' }).expect(200);
    expect(video.body.data).toMatchObject({ kind: 'video', body: '', youtubeId: 'Aye-26h2v4s', i18n: { hi: { title: 'वीडियो' }, en: { title: 'Clip' } } });
    expect(JSON.stringify(video.body.data)).not.toMatch(/पुराना|old/);
    await remove(`/videos/${id}`).expect(204);
  });

  it('deletes the files of a deleted course', async () => {
    const course = await form('post', '/courses', { title: 'Short', price: '1', type: 'content' }, { image: [PNG, 'c.png', 'image/png'] }).expect(201);
    const lesson = await form('post', `/courses/${course.body.data.id}/videos`, { kind: 'pdf', title: 'Only' }, pdfFile).expect(201);
    const key = (await lessonPdf(lesson.body.data.id))!;
    await remove(`/courses/${course.body.data.id}`).expect(204);
    expect(existsSync(resolveKey('private', key))).toBe(false);
  });
});

describe('book courses and awards', () => {
  it('shows the published books of a course with their awards, in the chosen order', async () => {
    const [first, second] = bookIds as [string, string];
    const awards = [{ name: 'Literature Prize', year: 2024, i18n: { hi: { name: 'साहित्य पुरस्कार' }, en: { name: 'Literature Prize' } } }, { name: 'Readers’ Choice', year: '' }];
    const book = (await Book.findById(first))!;
    const saved = await form('patch', `/books/${first}`, { title: book.title, pricePdf: '99', awards: JSON.stringify(awards) }).expect(200);
    expect(saved.body.data.awards).toEqual([awards[0], { name: 'Readers’ Choice', year: null }]);
    // A form without the field leaves the awards alone.
    await form('patch', `/books/${first}`, { title: book.title, pricePdf: '99' }).expect(200);

    const course = async () => (await request(app).get(`/api/courses/${SLUG}`).expect(200)).body.data.books as { slug: string; awards: unknown[] }[];
    expect(await course()).toMatchObject([{ slug: book.slug, awards: [{ year: 2024 }, { year: null }] }, { awards: [] }]);
    expect((await request(app).get(`/api/books/${book.slug}`).expect(200)).body.data.book.awards).toHaveLength(2);

    await form('patch', `/courses/${courseId}`, { title: 'Book of calm', price: '300', type: 'book', bookIds: JSON.stringify([second, first]) }).expect(200);
    await Book.updateOne({ _id: second }, { $set: { isPublished: false } });
    expect((await course()).map((b) => b.slug)).toEqual([book.slug]);
    const wrong = await form('patch', `/books/${first}`, { title: book.title, awards: JSON.stringify([{ name: '', year: 3000 }]) }).expect(400);
    expect(Object.keys(wrong.body.error.fields).sort()).toEqual(['awards.0.name', 'awards.0.year']);
    // A deleted book leaves its courses.
    await remove(`/books/${second}`).expect(204);
    expect((await Course.findById(courseId))?.books.map(String)).toEqual([first]);
  });
});

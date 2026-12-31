import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Admin } from '../src/models/Admin';
import { Course } from '../src/models/Course';
import { joinLanguages, localize, splitLanguages } from '../src/shared/utils/i18n';
import { hashPassword } from '../src/utils/passwords';
import { csrfAgent, setupTestApp, teardownTestApp } from './helpers';

let app: Express;
let admin: Awaited<ReturnType<typeof csrfAgent>>;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

function form(method: 'post' | 'patch', url: string, fields: Record<string, string>, image?: string) {
  let r = admin.agent[method](url).set('x-csrf-token', admin.token);
  for (const [k, v] of Object.entries(fields)) r = r.field(k, v);
  return image ? r.attach(image, PNG, { filename: 'a.png', contentType: 'image/png' }) : r;
}

beforeAll(async () => {
  app = await setupTestApp();
  await Admin.create({ username: 'editor', passwordHash: await hashPassword('editor-pass-1'), role: 'admin' });
  admin = await csrfAgent(app);
  await admin.post('/api/admin/auth/login', { username: 'editor', password: 'editor-pass-1' }).expect(200);
});
afterAll(async () => {
  await teardownTestApp();
});

describe('localize', () => {
  const item = { id: '1', title: 'Yoga', price: 5, i18n: { hi: { title: 'योग' }, en: { title: 'Yoga', description: 'Only English' } } };

  it('puts in the texts of the chosen language and shows the other one for what is missing', () => {
    expect(localize(item, 'hi')).toEqual({ id: '1', title: 'योग', price: 5, description: 'Only English' });
    expect(localize(item, 'en')).toEqual({ id: '1', title: 'Yoga', price: 5, description: 'Only English' });
  });

  it('works at any depth and leaves other data alone', () => {
    const data = { items: [item, { title: 'Old', tags: ['a', null], at: null }], total: 2 };
    expect(localize(data, 'hi')).toEqual({ items: [localize(item, 'hi'), { title: 'Old', tags: ['a', null], at: null }], total: 2 });
    expect(localize(null, 'hi')).toBeNull();
  });
});

describe('admin form texts', () => {
  it('files a record without translations by its script, and saves it back unchanged', () => {
    const base = { title: 'Emotional Command', description: 'भावनाओं पर नियंत्रण', level: '' };
    const texts = splitLanguages(base);
    expect(texts).toEqual({ hi: { title: '', description: base.description, level: '' }, en: { title: base.title, description: '', level: '' } });
    expect(joinLanguages(texts)).toEqual({ base, i18n: { hi: { description: base.description }, en: { title: base.title } } });
  });

  it('does not copy a text into the second tab when one language was left empty', () => {
    expect(splitLanguages({ title: 'योग' }, { hi: { title: 'योग' } })).toEqual({ hi: { title: 'योग' }, en: { title: '' } });
  });

  it('uses English for the plain fields, else Hindi', () => {
    expect(joinLanguages({ hi: { title: ' योग ' }, en: { title: '' } }).base.title).toBe('योग');
    expect(joinLanguages({ hi: { title: 'योग' }, en: { title: 'Yoga' } }).base.title).toBe('Yoga');
  });
});

describe('saving both languages', () => {
  const i18n = { hi: { title: 'योग शिविर', location: 'गोवा' }, en: { title: 'Yoga Camp', location: 'Goa' } };

  it('stores them on a programme and sends them to the site and the panel', async () => {
    const fields = { title: 'Yoga Camp', location: 'Goa', category: 'retreat', price: '500', isPublished: 'true' };
    const saved = await form('post', '/api/admin/events', { ...fields, i18n: JSON.stringify(i18n) }).expect(201);
    expect(saved.body.data).toMatchObject({ slug: 'yoga-camp', title: 'Yoga Camp', i18n });
    const found = await admin.agent.get(`/api/admin/events?q=${encodeURIComponent('शिविर')}`).expect(200);
    expect(found.body.data).toHaveLength(1);

    // A form without translations replaces both languages, so an old one can't hide the new text.
    const edited = await form('patch', `/api/admin/events/${saved.body.data.id}`, { ...fields, title: 'Yoga Week' }).expect(200);
    expect(edited.body.data).not.toHaveProperty('i18n');
  });

  it('sends a course in both languages, but not its long texts where they are not shown', async () => {
    const texts = { hi: { title: 'योग कोर्स', description: 'विवरण' }, en: { title: 'Yoga Course' } };
    await form('post', '/api/admin/courses', { title: 'Yoga Course', price: '10', isPublished: 'true', i18n: JSON.stringify(texts) }, 'image').expect(201);
    expect((await request(app).get('/api/courses/yoga-course').expect(200)).body.data.course.i18n).toEqual(texts);

    const book = { hi: { title: 'गीता', description: 'लंबा विवरण' }, en: { title: 'Gita' } };
    await form('post', '/api/admin/books', { title: 'Gita', isPublished: 'true', i18n: JSON.stringify(book) }, 'cover').expect(201);
    expect((await request(app).get('/api/books').expect(200)).body.data[0].i18n).toEqual({ hi: { title: 'गीता' }, en: { title: 'Gita' } });
    expect((await request(app).get('/api/books/gita').expect(200)).body.data.book.i18n).toEqual(book);
  });

  it('finds books and names the library filters in both languages', async () => {
    const add = (title: string, category: string, i18n?: unknown) =>
      form('post', '/api/admin/books', { title, category, language: 'Hindi', isPublished: 'true', ...(i18n ? { i18n: JSON.stringify(i18n) } : {}) }, 'cover').expect(201);
    await add('Breath', 'Yoga');
    await add('Posture', 'Yoga', { hi: { title: 'आसन', category: 'योग', language: 'हिन्दी' } });
    await add('Reason', 'Philosophy');

    const titles = async (query: string) =>
      (await request(app).get(`/api/books?${query}`).expect(200)).body.data.map((book: { title: string }) => book.title).sort();
    expect(await titles(`q=${encodeURIComponent('आसन')}`)).toEqual(['Posture']);
    expect(await titles('q=posture')).toEqual(['Posture']);

    const filters = (await request(app).get('/api/books/filters').expect(200)).body.data;
    expect(filters.categories).toEqual([
      { value: 'Philosophy', label: 'Philosophy', count: 1 },
      { value: 'Yoga', label: 'Yoga', count: 2, i18n: { hi: { label: 'योग' } } },
    ]);
    expect(filters.languages).toEqual([{ value: 'Hindi', label: 'Hindi', count: 3, i18n: { hi: { label: 'हिन्दी' } } }]);
    // The value, not the label, selects the books.
    expect(await titles('category=Yoga')).toEqual(['Breath', 'Posture']);
  });

  it('refuses unknown languages, unknown fields and broken data', async () => {
    const fields = { title: 'X', price: '10' };
    for (const bad of ['{', '[]', '{"fr":{"title":"X"}}', '{"hi":{"price":"1"}}', `{"hi":{"title":"${'x'.repeat(201)}"}}`]) {
      const res = await form('post', '/api/admin/courses', { ...fields, i18n: bad }, 'image').expect(400);
      expect(Object.keys(res.body.error.fields)[0]).toMatch(/^i18n/);
    }
    expect(await Course.countDocuments({ title: 'X' })).toBe(0);
  });
});

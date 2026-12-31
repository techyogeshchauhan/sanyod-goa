import { existsSync } from 'node:fs';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Admin } from '../src/models/Admin';
import { AuditLog } from '../src/models/AuditLog';
import { GalleryPhoto } from '../src/models/GalleryPhoto';
import { resolveKey } from '../src/services/storage';
import { CSRF_HEADER_NAME } from '../src/shared/constants';
import { hashPassword } from '../src/utils/passwords';
import { csrfAgent, setupTestApp, teardownTestApp } from './helpers';

// Photos of the slideshow on the home page: what visitors get, and how admins manage them.

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const file = (key: string) => resolveKey('public', key);

let app: Express;
let admin: Awaited<ReturnType<typeof csrfAgent>>;

beforeAll(async () => {
  app = await setupTestApp();
  await Admin.create({ username: 'helper', passwordHash: await hashPassword('helper-pass-1'), role: 'admin' });
  admin = await csrfAgent(app);
  await admin.post('/api/admin/auth/login', { username: 'helper', password: 'helper-pass-1' }).expect(200);
});
afterAll(teardownTestApp);
beforeEach(async () => {
  await GalleryPhoto.deleteMany({});
  await AuditLog.deleteMany({});
});

const form = { captionHi: 'आश्रम', captionEn: 'The ashram', sortOrder: 1, isPublished: true };
function send(method: 'post' | 'put', over: Partial<typeof form> = {}, id = '', picture: Buffer | null = PNG) {
  let r = admin.agent[method](`/api/admin/gallery${id && `/${id}`}`).set(CSRF_HEADER_NAME, admin.token);
  for (const [k, v] of Object.entries({ ...form, ...over })) r = r.field(k, String(v));
  return picture ? r.attach('image', picture, { filename: 'p.png', contentType: 'image/png' }) : r;
}
const shown = async () => (await request(app).get('/api/gallery').expect(200)).body.data as { id: string; image: string; captionHi: string; captionEn: string }[];
const stored = async (id: string) => (await GalleryPhoto.findById(id).orFail()).image;

describe('home page gallery', () => {
  it('shows visitors the published photos in order, without admin fields', async () => {
    const second = (await send('post', { captionEn: 'Second', sortOrder: 2 }).expect(201)).body.data;
    await send('post', { captionEn: 'First', sortOrder: 1 }).expect(201);
    await send('post', { captionEn: 'Hidden', sortOrder: 0, isPublished: false }).expect(201);
    const photos = await shown();
    expect(photos.map((p) => p.captionEn)).toEqual(['First', 'Second']);
    expect(photos[1]).toEqual({ id: second.id, image: second.image, captionHi: 'आश्रम', captionEn: 'Second' });
    await request(app).get(second.image).expect(200).expect('Content-Type', /png/);
    const all = (await admin.agent.get('/api/admin/gallery').expect(200)).body.data;
    expect(all.map((p: { captionEn: string; isPublished: boolean }) => [p.captionEn, p.isPublished])).toEqual([['Hidden', false], ['First', true], ['Second', true]]);
  });

  it('needs a photo and one caption, and refuses files that are not pictures', async () => {
    const fields = async (r: ReturnType<typeof send>) => (await r.expect(400)).body.error.fields as Record<string, string>;
    expect(await fields(send('post', {}, '', null))).toHaveProperty('image');
    expect(await fields(send('post', {}, '', Buffer.from('<svg onload="alert(1)"/>')))).toHaveProperty('image');
    expect(await fields(send('post', { captionHi: ' ', captionEn: '' }))).toEqual({ captionHi: 'Add a caption in Hindi or English.' });
    for (const sortOrder of [-1, 1.5, 10_000, 'first']) {
      expect(await fields(send('post', { sortOrder: sortOrder as number })), String(sortOrder)).toEqual({ sortOrder: 'Enter a whole number between 0 and 9999' });
    }
    expect(await GalleryPhoto.countDocuments()).toBe(0);
    await send('post', { captionEn: '' }).expect(201);
  });

  it('keeps the photo when only its texts change, and removes a replaced or deleted file', async () => {
    const { id } = (await send('post').expect(201)).body.data;
    const first = await stored(id);
    const edited = (await send('put', { captionEn: 'New caption', isPublished: false }, id, null).expect(200)).body.data;
    expect(edited).toMatchObject({ captionEn: 'New caption', isPublished: false, image: `/media/${first}` });
    expect(existsSync(file(first))).toBe(true);
    expect(await shown()).toEqual([]);

    const replaced = (await send('put', {}, id).expect(200)).body.data;
    const next = await stored(id);
    expect(next).not.toBe(first);
    expect(replaced.image).toBe(`/media/${next}`);
    expect([existsSync(file(first)), existsSync(file(next))]).toEqual([false, true]);

    await admin.agent.delete(`/api/admin/gallery/${id}`).set(CSRF_HEADER_NAME, admin.token).expect(204);
    expect(existsSync(file(next))).toBe(false);
    await admin.agent.delete(`/api/admin/gallery/${id}`).set(CSRF_HEADER_NAME, admin.token).expect(404);
    await send('put', {}, id).expect(404);
    const log = await AuditLog.find().sort({ _id: 1 });
    expect(log.map((l) => [l.action, l.adminUsername, (l.details as { caption: string }).caption])).toEqual([
      ['gallery.create', 'helper', 'The ashram'],
      ['gallery.update', 'helper', 'New caption'],
      ['gallery.update', 'helper', 'The ashram'],
      ['gallery.delete', 'helper', 'The ashram'],
    ]);
  });

  it('is managed by admins only, and counted on the dashboard', async () => {
    const guest = await csrfAgent(app);
    await guest.agent.get('/api/admin/gallery').expect(401);
    await guest.post('/api/admin/gallery', form).expect(401);
    await admin.agent.post('/api/admin/gallery').field('captionEn', 'x').attach('image', PNG, 'p.png').expect(403); // no CSRF token
    await send('post').expect(201);
    await send('post', { isPublished: false }).expect(201);
    expect((await admin.agent.get('/api/admin/sections').expect(200)).body.data.gallery).toEqual({ published: 1, hidden: 1 });
  });
});

import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Admin } from '../src/models/Admin';
import { AuditLog } from '../src/models/AuditLog';
import { Book } from '../src/models/Book';
import { Course } from '../src/models/Course';
import { CourseVideo } from '../src/models/CourseVideo';
import { Event } from '../src/models/Event';
import { EventBooking } from '../src/models/EventBooking';
import { Payment } from '../src/models/Payment';
import { getSettings } from '../src/models/Settings';
import { upiLink } from '../src/shared/utils/upi';
import { hashPassword } from '../src/utils/passwords';
import { csrfAgent, setupTestApp, teardownTestApp } from './helpers';

// Which UPI ID a customer is asked to pay, and who may change it.

type Client = Awaited<ReturnType<typeof csrfAgent>>;
type Files = Record<string, [Buffer, string, string]>;

let app: Express;
let chief: Client;
let helper: Client;
let customer: Client;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const qr: Files = { qrImage: [PNG, 'qr.png', 'image/png'] };
const address = { fullName: 'Ravi Kumar', phone: '9876543210', address: '12 MG Road', city: 'Pune', state: 'Maharashtra', pincode: '411001' };

function form(c: Client, method: 'post' | 'patch' | 'put', url: string, fields: Record<string, string>, files: Files = {}) {
  let r = c.agent[method](url).set('x-csrf-token', c.token);
  for (const [k, v] of Object.entries(fields)) r = r.field(k, v);
  for (const [k, [buf, filename, contentType]] of Object.entries(files)) r = r.attach(k, buf, { filename, contentType });
  return r;
}
async function adminLogin(username: string): Promise<Client> {
  const c = await csrfAgent(app);
  await c.post('/api/admin/auth/login', { username, password: 'admin-pass-1' }).expect(200);
  return c;
}
const saveSettings = (fields: Record<string, string>, files: Files = {}) => form(chief, 'put', '/api/admin/settings', { workingHours: '[]', ...fields }, files);

const EVENT = { title: 'Yoga Camp', category: 'retreat', price: '500', isPublished: 'true' };
const COURSE = { title: 'Yoga Course', price: '900', isPublished: 'true' };

beforeAll(async () => {
  app = await setupTestApp();
  await Admin.create(
    { username: 'chief', passwordHash: await hashPassword('admin-pass-1'), role: 'superadmin' },
    { username: 'helper', passwordHash: await hashPassword('admin-pass-1'), role: 'admin' },
  );
  [chief, helper, customer] = await Promise.all([adminLogin('chief'), adminLogin('helper'), csrfAgent(app)]);
  await customer.post('/api/auth/register', { name: 'Ravi', email: 'ravi@example.com', password: 'secret123' }).expect(200);
  await customer.post('/api/auth/login', { email: 'ravi@example.com', password: 'secret123' }).expect(200);
});

afterAll(async () => {
  await teardownTestApp();
});

/** The state of a site that ran the previous version: separate book IDs and two shared pictures. */
beforeEach(async () => {
  await Promise.all([Event, Course, CourseVideo, Book, Payment, EventBooking, AuditLog].map((m) => (m as typeof Event).deleteMany({})));
  const s = await getSettings();
  Object.assign(s, { upiIdDefault: 'main@upi', upiIdPdf: 'pdf@upi', upiIdHardcopy: 'hard@upi', upiIdBooks: '', defaultUpiSaved: false, qrImageBooks: '/Books/QR.jpg', qrImageCourses: '/images/Qr.png' });
  await s.save();
  await Book.create({ slug: 'gita', title: 'Gita', cover: '/Books/gita.jpg', pricePdf: 9_900, priceHardcopy: 29_900, hardcopyAvailable: true, isPublished: true });
});

const bookPayTo = async () => (await request(app).get('/api/books/gita').expect(200)).body.data.payTo;
const coursePayTo = async (slug: string) => (await request(app).get(`/api/courses/${slug}`).expect(200)).body.data.payTo;
const eventPayTo = async (slug: string) =>
  (await customer.agent.get('/api/events').expect(200)).body.data.find((e: { slug: string }) => e.slug === slug).payTo;

describe('books', () => {
  it('keep their old UPI IDs and picture until the shared one is saved', async () => {
    expect(await bookPayTo()).toEqual({ pdf: { upiId: 'pdf@upi', qrImage: '/Books/QR.jpg' }, hardcopy: { upiId: 'hard@upi', qrImage: '/Books/QR.jpg' } });
    const settings = (await chief.agent.get('/api/admin/settings').expect(200)).body.data;
    expect(settings).toMatchObject({ upiIdBooks: '', oldBookUpiIds: { pdf: 'pdf@upi', hardcopy: 'hard@upi' } });

    await saveSettings({ upiIdDefault: 'main@upi', upiIdBooks: '', contactEmail: 'a@example.com' }).expect(200);
    expect((await bookPayTo()).pdf.upiId).toBe('pdf@upi');
  });

  it('use one UPI ID for the PDF and the hard copy, without the old picture', async () => {
    const saved = await saveSettings({ upiIdDefault: 'main@upi', upiIdBooks: 'books@upi' }).expect(200);
    expect(saved.body.data).toMatchObject({ upiIdBooks: 'books@upi', oldBookUpiIds: null, qrImageBooks: '' });
    const one = { upiId: 'books@upi', qrImage: null };
    expect(await bookPayTo()).toEqual({ pdf: one, hardcopy: one });
    // The previous version of the site reads these two.
    expect(await getSettings()).toMatchObject({ upiIdPdf: 'books@upi', upiIdHardcopy: 'books@upi' });
    const log = await AuditLog.findOne({ action: 'settings.update' }).lean();
    expect(log?.details).toEqual({ upiIdBooks: { from: '', to: 'books@upi' } });
  });

  it('record the UPI ID the customer was asked to pay, for both formats', async () => {
    await saveSettings({ upiIdDefault: 'main@upi', upiIdBooks: 'books@upi' }).expect(200);
    const buy = (fields: Record<string, string>) => form(customer, 'post', '/api/payments', { itemSlug: 'gita', ...fields }, { screenshot: [PNG, 'p.png', 'image/png'] });
    await buy({ itemType: 'book_pdf', upiTransactionId: 'UTRPDF0001' }).expect(201);
    await buy({ itemType: 'book_hardcopy', upiTransactionId: 'UTRHARD001', shippingAddress: JSON.stringify(address) }).expect(201);
    expect((await Payment.find().lean()).map((p) => p.paidToUpiId)).toEqual(['books@upi', 'books@upi']);
    // Changing the ID later must not rewrite what earlier customers saw.
    await saveSettings({ upiIdDefault: 'main@upi', upiIdBooks: 'new@upi' }).expect(200);
    const list = (await helper.agent.get('/api/admin/payments').expect(200)).body.data;
    expect(list.map((p: { paidToUpiId: string }) => p.paidToUpiId)).toEqual(['books@upi', 'books@upi']);
  });
});

describe.each([
  { name: 'programme', url: '/api/admin/events', fields: EVENT, cover: {} as Files, payTo: () => eventPayTo('yoga-camp'), oldPicture: '/Books/QR.jpg' },
  { name: 'course', url: '/api/admin/courses', fields: COURSE, cover: { image: [PNG, 'c.png', 'image/png'] } as Files, payTo: () => coursePayTo('yoga-course'), oldPicture: null },
])('a $name', ({ url, fields, cover, payTo, oldPicture }) => {
  const send = (c: Client, extra: Record<string, string> = {}, files: Files = {}) => form(c, 'post', url, { ...fields, ...extra }, { ...cover, ...files });
  const create = async (extra: Record<string, string> = {}, files: Files = {}) => (await send(chief, extra, files).expect(201)).body.data;

  it('without its own UPI ID uses the site default', async () => {
    await create();
    expect(await payTo()).toEqual({ upiId: 'main@upi', qrImage: oldPicture });
    await saveSettings({ upiIdDefault: 'other@upi', upiIdBooks: '' }).expect(200);
    expect(await payTo()).toEqual({ upiId: 'other@upi', qrImage: null });
  });

  it('with its own UPI ID never shows the shared picture', async () => {
    const item = await create({ upiId: 'own@upi' });
    expect(item).toMatchObject({ upiId: 'own@upi', qrImage: null });
    expect(await payTo()).toEqual({ upiId: 'own@upi', qrImage: null });
    const log = await AuditLog.findOne({ action: 'upi.change' }).lean();
    expect(log?.details).toMatchObject({ title: fields.title, from: '(site default)', to: 'own@upi' });
  });

  it('drops its own picture when the UPI ID changes, and keeps it on other edits', async () => {
    const item = await create({ upiId: 'own@upi' }, qr);
    expect(item.qrImage).toMatch(/^\/media\/payments\/qr_/);
    const edited = await form(chief, 'patch', `${url}/${item.id}`, { ...fields, price: '700', upiId: 'own@upi' }).expect(200);
    expect(edited.body.data.qrImage).toBe(item.qrImage);

    const moved = await form(chief, 'patch', `${url}/${item.id}`, { ...fields, upiId: 'new@upi' }).expect(200);
    expect(moved.body.data).toMatchObject({ upiId: 'new@upi', qrImage: null });
    await request(app).get(item.qrImage).expect(404);

    await form(chief, 'patch', `${url}/${item.id}`, { ...fields, upiId: '' }).expect(200);
    expect((await payTo()).upiId).toBe('main@upi');
  });

  it('refuses a badly written UPI ID, and a picture without an ID', async () => {
    for (const upiId of ['98765', 'name@', '@bank', 'na me@bank', 'name@bank.com']) {
      const res = await send(chief, { upiId }).expect(400);
      expect(res.body.error.fields).toHaveProperty('upiId');
    }
    expect((await send(chief, {}, qr).expect(400)).body.error.fields).toHaveProperty('upiId');
    expect(await Promise.all([Event.countDocuments(), Course.countDocuments()])).toEqual([0, 0]);
  });

  it('lets an ordinary admin edit everything except where the money goes', async () => {
    await send(helper, { upiId: 'thief@upi' }).expect(403);
    const item = await create({ upiId: 'own@upi' }, qr);
    const edit = (extra: Record<string, string>, files: Files = {}) => form(helper, 'patch', `${url}/${item.id}`, { ...fields, price: '650', ...extra }, files);
    await edit({ upiId: 'thief@upi' }).expect(403);
    await edit({ upiId: '' }).expect(403);
    await edit({ removeQrImage: 'true' }).expect(403);
    await edit({}, qr).expect(403);
    expect(await payTo()).toEqual({ upiId: 'own@upi', qrImage: item.qrImage });

    const ok = await edit({}).expect(200); // the panel leaves the UPI fields out for them
    expect(ok.body.data).toMatchObject({ price: 65_000, upiId: 'own@upi', qrImage: item.qrImage });
  });
});

it('programmes use the courses picture once a super admin sets one', async () => {
  await form(chief, 'post', '/api/admin/events', EVENT).expect(201);
  const saved = await saveSettings({ upiIdDefault: 'main@upi', upiIdBooks: '' }, { qrImageCourses: [PNG, 'qr.png', 'image/png'] }).expect(200);
  expect(await eventPayTo('yoga-camp')).toEqual({ upiId: 'main@upi', qrImage: saved.body.data.qrImageCourses });
});

it('the dead course QR of the old site is never shown', async () => {
  await form(chief, 'post', '/api/admin/courses', COURSE, { image: [PNG, 'c.png', 'image/png'] }).expect(201);
  expect(await coursePayTo('yoga-course')).toEqual({ upiId: 'main@upi', qrImage: null });
  expect((await chief.agent.get('/api/admin/settings').expect(200)).body.data.qrImageCourses).toBe('');
});

it('a booking records the programme UPI ID', async () => {
  await form(chief, 'post', '/api/admin/events', { ...EVENT, upiId: 'camp@upi' }).expect(201);
  await customer
    .post('/api/event-bookings', { eventSlug: 'yoga-camp', name: 'Ravi', email: 'ravi@example.com', phone: '9876543210', upiTransactionId: 'UTRCAMP001' })
    .expect(201);
  expect((await EventBooking.findOne().lean())?.paidToUpiId).toBe('camp@upi');
});

it('the public settings no longer carry any UPI ID', async () => {
  const body = JSON.stringify((await request(app).get('/api/settings/public').expect(200)).body);
  expect(body).not.toMatch(/upi/i);
});

it('builds a payment link that UPI apps accept', () => {
  expect(upiLink('own.id-1@okaxis', 49_950, 'yoga-camp')).toBe('upi://pay?pa=own.id-1@okaxis&pn=SANYOD&am=499.50&cu=INR&tn=yoga-camp');
  expect(upiLink('a1@upi', 100, 'गीता')).toBe('upi://pay?pa=a1@upi&pn=SANYOD&am=1.00&cu=INR');
});

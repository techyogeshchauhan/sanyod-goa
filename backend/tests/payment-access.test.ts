import type { Express } from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Admin } from '../src/models/Admin';
import { Book } from '../src/models/Book';
import { Course } from '../src/models/Course';
import { EventBooking } from '../src/models/EventBooking';
import { Payment } from '../src/models/Payment';
import { getSettings } from '../src/models/Settings';
import { User } from '../src/models/User';
import { seedBooks, seedCourses, seedCourseVideos } from '../src/scripts/seed';
import { hashPassword } from '../src/utils/passwords';
import { csrfAgent, seedUpcomingEvents, setupTestApp, teardownTestApp } from './helpers';

/** Payment and access rules that span several purchases, users or item types. */
let app: Express;
type Client = Awaited<ReturnType<typeof csrfAgent>>;
let admin: Client;

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const address = JSON.stringify({ fullName: 'Ravi Kumar', phone: '9876543210', address: '12 MG Road', city: 'Pune', state: 'Maharashtra', pincode: '411001' });

beforeAll(async () => {
  app = await setupTestApp();
  await seedCourses();
  await seedCourseVideos();
  await seedBooks();
  await seedUpcomingEvents();
  await Admin.create({ username: 'boss', passwordHash: await hashPassword('admin-pass-1'), role: 'superadmin' });
  const settings = await getSettings();
  Object.assign(settings, { upiIdDefault: 'test@upi', upiIdPdf: 'test@upi', upiIdHardcopy: 'test@upi' });
  await settings.save();
  admin = await csrfAgent(app);
  await admin.post('/api/admin/auth/login', { username: 'boss', password: 'admin-pass-1' }).expect(200);
});

afterAll(async () => {
  await teardownTestApp();
});

async function customer(email: string) {
  const c = await csrfAgent(app);
  await c.post('/api/auth/register', { name: 'Reader One', email, password: 'secret123' }).expect(200);
  await c.post('/api/auth/login', { email, password: 'secret123' }).expect(200);
  return c;
}

const ITEMS = {
  pdf: { itemType: 'book_pdf', itemSlug: 'patience-in-life' },
  hardcopy: { itemType: 'book_hardcopy', itemSlug: 'patience-in-life', shippingAddress: address },
  course: { itemType: 'course', itemSlug: 'emotional-command', paymentMethod: 'upi' },
  emptyCourse: { itemType: 'course', itemSlug: 'audio-book-dhairya', paymentMethod: 'upi' },
};

async function buy(c: Client, item: keyof typeof ITEMS, upiTransactionId: string) {
  let r = c.agent.post('/api/payments').set('x-csrf-token', c.token);
  for (const [k, v] of Object.entries({ ...ITEMS[item], upiTransactionId })) r = r.field(k, v);
  const res = await r.attach('screenshot', PNG, { filename: 'paid.png', contentType: 'image/png' });
  return { status: res.status, code: res.body.error?.code as string | undefined, id: res.body.data?.payment?.id as string };
}

const book = (c: Client, upiTransactionId: string) =>
  c.post('/api/event-bookings', { eventSlug: 'stress-management-workshop', name: 'Yogi', email: 'yogi@example.com', phone: '9876543210', upiTransactionId });
const approve = (id: string) => admin.post(`/api/admin/payments/${id}/approve`);
const reject = (id: string) => admin.post(`/api/admin/payments/${id}/reject`, { reason: 'Returned' });
const patchAdmin = (url: string, body: object) => admin.agent.patch(url).set('x-csrf-token', admin.token).send(body);
const purchase = async (c: Client) => (await c.agent.get('/api/books/patience-in-life').expect(200)).body.data.purchase;
const videoIds = async (c: Client) =>
  (await c.agent.get('/api/courses/emotional-command/videos').expect(200)).body.data.filter((v: { youtubeId?: string }) => v.youtubeId).length;

describe('deactivated users', () => {
  it('lose their videos and purchase status at once, and get them back when reactivated', async () => {
    const c = await customer('deactivated@example.com');
    const paid = await buy(c, 'course', 'DEACT0000001');
    await approve(paid.id).expect(200);
    expect(await videoIds(c)).toBe(16);

    const user = await User.findOne({ email: 'deactivated@example.com' });
    await patchAdmin(`/api/admin/users/${user?._id}`, { isActive: false }).expect(200);
    expect(await videoIds(c)).toBe(0);
    expect((await c.agent.get('/api/courses/emotional-command').expect(200)).body.data.purchase).toBeNull();
    expect(await purchase(c)).toBeNull();
    // The guarded pages still explain why.
    expect((await c.agent.get('/api/library/courses').expect(403)).body.error.code).toBe('ACCOUNT_DISABLED');

    await patchAdmin(`/api/admin/users/${user?._id}`, { isActive: true }).expect(200);
    await c.post('/api/auth/login', { email: 'deactivated@example.com', password: 'secret123' }).expect(200);
    expect(await videoIds(c)).toBe(16);
  });
});

describe('a course without videos', () => {
  it('cannot be bought until the admin publishes a video', async () => {
    const c = await customer('empty.course@example.com');
    const course = await Course.findOne({ slug: 'audio-book-dhairya' });
    expect((await buy(c, 'emptyCourse', 'EMPTY0000001')).status).toBe(400);

    const input = { title: 'Chapter 1', youtube: 'Aye-26h2v4s', isPublished: false };
    const video = await admin.post(`/api/admin/courses/${course?._id}/videos`, input).expect(201);
    expect((await buy(c, 'emptyCourse', 'EMPTY0000001')).status).toBe(400); // hidden videos don't count
    expect(await Payment.countDocuments({ upiTransactionId: 'EMPTY0000001' })).toBe(0);

    await patchAdmin(`/api/admin/videos/${video.body.data.id}`, { ...input, isPublished: true }).expect(200);
    expect((await buy(c, 'emptyCourse', 'EMPTY0000001')).status).toBe(201);
  });
});

describe('one UPI transaction pays for one thing', () => {
  it('refuses the same ID for another item type, another user, a booking, or in another letter case', async () => {
    const a = await customer('utr.first@example.com');
    const b = await customer('utr.second@example.com');
    expect((await buy(a, 'course', 'UTRshared001')).status).toBe(201);

    for (const [who, item, id] of [
      [a, 'pdf', 'UTRshared001'],
      [b, 'hardcopy', 'UTRshared001'],
      [b, 'course', 'utrSHARED001'],
    ] as const) {
      expect(await buy(who, item, id)).toMatchObject({ status: 409, code: 'DUPLICATE_TRANSACTION' });
    }
    const booking = await book(b, 'UTRSHARED001');
    expect(booking.status).toBe(409);
    expect(booking.body.error).toMatchObject({ code: 'DUPLICATE_TRANSACTION', fields: { upiTransactionId: expect.any(String) } });

    // Nothing is left behind by the refused attempts, so the customer can submit the right ID.
    expect(await Payment.countDocuments({ upiTransactionId: /^utrshared001$/i })).toBe(1);
    expect(await EventBooking.countDocuments({ upiTransactionId: /^utrshared001$/i })).toBe(0);
    expect((await buy(b, 'hardcopy', 'UTRSECOND001')).status).toBe(201);
  });

  it('refuses a purchase that reuses the ID of a programme booking, until that booking is cancelled', async () => {
    const c = await customer('utr.booking@example.com');
    const booked = await book(c, 'BOOKED000001').expect(201);
    expect(await buy(c, 'pdf', 'BOOKED000001')).toMatchObject({ status: 409, code: 'DUPLICATE_TRANSACTION' });
    await patchAdmin(`/api/admin/event-bookings/${booked.body.data.id}`, { status: 'cancelled', notify: false }).expect(200);
    expect((await buy(c, 'pdf', 'BOOKED000001')).status).toBe(201);
  });

  it('never accepts both of two simultaneous claims', async () => {
    const a = await customer('utr.race.a@example.com');
    const b = await customer('utr.race.b@example.com');
    for (let i = 0; i < 5; i++) {
      const id = `RACE0000000${i}`;
      await Promise.all([buy(a, 'pdf', id), buy(b, 'course', id), book(b, id)]);
      const active = (await Payment.countDocuments({ upiTransactionId: id })) + (await EventBooking.countDocuments({ upiTransactionId: id }));
      expect(active).toBeLessThanOrEqual(1);
      await Payment.deleteMany({ upiTransactionId: id });
    }
  });

  it('stops the admin approving duplicates that were stored before this rule', async () => {
    const a = await customer('utr.old.a@example.com');
    const b = await customer('utr.old.b@example.com');
    const first = await buy(a, 'pdf', 'OLDDUPE00001');
    const second = await buy(b, 'course', 'OLDDUPE00002');
    const booked = await book(b, 'OLDDUPE00003').expect(201);
    await Payment.updateOne({ _id: second.id }, { $set: { upiTransactionId: 'olddupe00001' } });
    await EventBooking.updateOne({ _id: booked.body.data.id }, { $set: { upiTransactionId: 'OLDDUPE00001' } });

    await approve(first.id).expect(200);
    const orderNumber = (await Payment.findById(first.id))?.orderNumber;
    const refused = await approve(second.id).expect(409);
    expect(refused.body.error.code).toBe('DUPLICATE_TRANSACTION');
    expect(refused.body.error.message).toContain(orderNumber);
    await patchAdmin(`/api/admin/event-bookings/${booked.body.data.id}`, { status: 'confirmed', notify: false }).expect(409);
    expect((await Payment.findById(second.id))?.status).toBe('pending');
    expect((await EventBooking.findById(booked.body.data.id))?.status).toBe('pending');

    // Rejecting the approved one frees the ID.
    await reject(first.id).expect(200);
    await approve(second.id).expect(200);
  });
});

describe('PDF access paid for twice (hard copy + PDF)', () => {
  /** Both purchases are pending before the first approval: afterwards the PDF can't be bought again. */
  async function bothApproved(email: string, prefix: string, order: ('pdf' | 'hardcopy')[]) {
    const c = await customer(email);
    const ids = { pdf: (await buy(c, 'pdf', `${prefix}00001`)).id, hardcopy: (await buy(c, 'hardcopy', `${prefix}00002`)).id };
    for (const k of order) await approve(ids[k]).expect(200);
    return { c, ids };
  }

  it('keeps the PDF when the hard copy is rejected later', async () => {
    const { c, ids } = await bothApproved('keep.pdf@example.com', 'KEEPPDF', ['hardcopy', 'pdf']);
    await reject(ids.hardcopy).expect(200);
    expect(await purchase(c)).toMatchObject({ pdf: 'approved', hardcopy: 'rejected', hardcopyOrderStatus: 'cancelled', canRead: true });
    // With the last approved payment gone, so is the access, and the PDF can be bought again.
    await reject(ids.pdf).expect(200);
    expect(await purchase(c)).toMatchObject({ pdf: 'rejected', canRead: false });
    expect((await buy(c, 'pdf', 'KEEPPDF00003')).status).toBe(201);
  });

  it('keeps the PDF that came with an approved hard copy when the PDF payment is rejected', async () => {
    const { c, ids } = await bothApproved('keep.hard@example.com', 'KEEPHRD', ['pdf', 'hardcopy']);
    await reject(ids.pdf).expect(200);
    expect(await purchase(c)).toMatchObject({ pdf: 'rejected', hardcopy: 'approved', canRead: true });
  });

  it('lets the user buy again after the admin revokes access that began with the hard copy', async () => {
    const { c, ids } = await bothApproved('revoke.both@example.com', 'REVBOTH', ['hardcopy', 'pdf']);
    const user = await User.findOne({ email: 'revoke.both@example.com' });
    const detail = (await admin.agent.get(`/api/admin/users/${user?._id}`).expect(200)).body.data;
    await admin.agent.delete(`/api/admin/entitlements/${detail.entitlements[0].id}`).set('x-csrf-token', admin.token).expect(204);
    expect(await purchase(c)).toMatchObject({ pdf: 'rejected', hardcopy: 'approved', canRead: false });
    expect((await Payment.findById(ids.pdf))?.rejectionReason).toBe('Access revoked by admin');
    expect((await buy(c, 'pdf', 'REVBOTH00003')).status).toBe(201);
    expect(await Book.countDocuments({ slug: 'patience-in-life' })).toBe(1);
  });
});

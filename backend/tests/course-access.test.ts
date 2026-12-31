import type { Express } from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Admin } from '../src/models/Admin';
import { Course } from '../src/models/Course';
import { Entitlement } from '../src/models/Entitlement';
import { Payment } from '../src/models/Payment';
import { getSettings } from '../src/models/Settings';
import { User } from '../src/models/User';
import { seedBooks, seedCourses, seedCourseVideos } from '../src/scripts/seed';
import { outbox } from '../src/services/email/mailer';
import { withOrderNumber } from '../src/services/purchases';
import { courseAccessEnd } from '../src/shared/utils/dates';
import { hashPassword } from '../src/utils/passwords';
import { csrfAgent, setupTestApp, teardownTestApp } from './helpers';

/** A course stays open for one year from the approval; then it can be bought again. Book PDFs don't expire. */
let app: Express;
type Client = Awaited<ReturnType<typeof csrfAgent>>;
let admin: Client;
let c: Client;
let userId: string;
let n = 0;

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const DAY = 86_400_000;
const COURSE = 'emotional-command';

beforeAll(async () => {
  app = await setupTestApp();
  await seedCourses();
  await seedCourseVideos();
  await seedBooks();
  await Admin.create({ username: 'boss', passwordHash: await hashPassword('admin-pass-1'), role: 'superadmin' });
  const settings = await getSettings();
  Object.assign(settings, { upiIdDefault: 'test@upi', upiIdPdf: 'test@upi', upiIdHardcopy: 'test@upi' });
  await settings.save();
  admin = await csrfAgent(app);
  await admin.post('/api/admin/auth/login', { username: 'boss', password: 'admin-pass-1' }).expect(200);
});

beforeEach(async () => {
  const email = `year${++n}@example.com`;
  c = await csrfAgent(app);
  await c.post('/api/auth/register', { name: 'Reader One', email, password: 'secret123' }).expect(200);
  await c.post('/api/auth/login', { email, password: 'secret123' }).expect(200);
  userId = String((await User.findOne({ email }))?._id);
});

afterAll(async () => {
  await teardownTestApp();
});

async function buy(itemType: 'course' | 'book_pdf' = 'course') {
  const fields = { itemType, itemSlug: itemType === 'course' ? COURSE : 'patience-in-life', paymentMethod: 'upi', upiTransactionId: `YEAR${String(++n).padStart(8, '0')}` };
  const res = await c.agent.post('/api/payments').set('x-csrf-token', c.token).field(fields).attach('screenshot', PNG, { filename: 'paid.png', contentType: 'image/png' });
  return { status: res.status, code: res.body.error?.code as string | undefined, id: res.body.data?.payment?.id as string };
}
const approve = (id: string) => admin.post(`/api/admin/payments/${id}/approve`).expect(200);
const reject = (id: string) => admin.post(`/api/admin/payments/${id}/reject`, { reason: 'Returned' }).expect(200);
const purchase = async () => (await c.agent.get(`/api/courses/${COURSE}`).expect(200)).body.data.purchase;
const unlocked = async () => (await c.agent.get(`/api/courses/${COURSE}/videos`).expect(200)).body.data.filter((v: { youtubeId?: string }) => v.youtubeId).length;
const library = async () => (await c.agent.get('/api/library/courses').expect(200)).body.data;
/** Moves everything about the user's purchases 366 days into the past: the year is over. */
async function aYearLater() {
  for (const p of await Payment.find({ user: userId })) await Payment.updateOne({ _id: p._id }, { $set: { reviewedAt: new Date(p.reviewedAt!.getTime() - 366 * DAY) } });
  for (const e of await Entitlement.find({ user: userId, expiresAt: { $ne: null } }))
    await Entitlement.updateOne({ _id: e._id }, { $set: { grantedAt: new Date(e.grantedAt!.getTime() - 366 * DAY), expiresAt: new Date(e.expiresAt!.getTime() - 366 * DAY) } });
}
const thisYearsEnd = () => courseAccessEnd(new Date()).toISOString();

it('is one year however often the payment is approved or access is granted at the same moment', async () => {
  for (let round = 0; round < 5; round++) {
    const user = await User.create({ name: 'Reader One', email: `twice${round}@example.com` });
    const course = await Course.findOne({ slug: COURSE }).orFail();
    const payment = await Payment.create({ user: user._id, itemType: 'course', item: course._id, amount: 100, upiTransactionId: `TWICE000${round}`, screenshot: 'x.png', orderNumber: `ORD-TWICE-${round}` });
    await Promise.all([1, 2, 3].map(() => approve(String(payment._id))));
    expect((await Entitlement.findOne({ user: user._id }).orFail()).expiresAt?.toISOString()).toBe(thisYearsEnd());

    const friend = await User.create({ name: 'Reader Two', email: `granted${round}@example.com` });
    const grant = { userId: String(friend._id), itemType: 'course', itemId: String(course._id) };
    const answers = await Promise.all([1, 2, 3].map(() => admin.post('/api/admin/entitlements', grant)));
    expect(answers.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect((await Entitlement.findOne({ user: friend._id }).orFail()).expiresAt?.toISOString()).toBe(thisYearsEnd());
    expect(await Payment.countDocuments({ user: friend._id })).toBe(1);
  }
});

it('gives a manual grant another order number when the first one is taken', async () => {
  const numbers = ['ORD-TAKEN', 'ORD-TAKEN', 'ORD-FREE'];
  await Payment.create({ user: userId, itemType: 'book_pdf', item: userId, amount: 0, upiTransactionId: 'TAKEN0001', screenshot: 'x', orderNumber: 'ORD-TAKEN' });
  const tried: string[] = [];
  const made = await withOrderNumber(async () => {
    tried.push(numbers[tried.length]!);
    return Payment.create({ user: userId, itemType: 'book_pdf', item: userId, amount: 0, upiTransactionId: 'TAKEN0002', screenshot: 'x', orderNumber: tried.at(-1) });
  });
  expect(made.orderNumber).toBe('ORD-FREE');
  expect(tried).toEqual(numbers);
});

it('ends at the end of the same date next year, in India', () => {
  expect(courseAccessEnd(new Date('2026-12-31T10:00:00+05:30')).toISOString()).toBe('2027-12-31T18:29:59.999Z');
  // 31 Dec 20:00 UTC is already 1 January in India.
  expect(courseAccessEnd(new Date('2026-12-31T20:00:00Z')).toISOString()).toBe('2028-01-01T18:29:59.999Z');
  expect(courseAccessEnd(new Date('2028-02-29T10:00:00+05:30')).toISOString()).toBe('2029-03-01T18:29:59.999Z');
});

describe('a bought course', () => {
  it('is open for one year from the approval, and says so', async () => {
    const paid = await buy();
    expect(await purchase()).toEqual({ status: 'pending', canWatch: false, expiresAt: null });
    outbox.length = 0;
    await approve(paid.id);
    expect(await purchase()).toEqual({ status: 'approved', canWatch: true, expiresAt: thisYearsEnd() });
    expect(await unlocked()).toBe(16);
    expect((await library())[0]).toMatchObject({ slug: COURSE, hasEnded: false, expiresAt: thisYearsEnd() });
    const day = courseAccessEnd(new Date()).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'Asia/Kolkata' });
    await expect.poll(() => outbox.find((m) => /Payment Approved/.test(m.subject))?.html).toContain(day);
    expect((await buy()).code).toBe('ALREADY_PURCHASED');
  });

  it('closes when the year is over and can then be bought again for another year', async () => {
    const first = await buy();
    await approve(first.id);
    await aYearLater();
    expect(await unlocked()).toBe(0);
    expect(await purchase()).toMatchObject({ status: 'approved', canWatch: false, expiresAt: expect.any(String) });
    expect((await library())[0]).toMatchObject({ slug: COURSE, hasEnded: true });

    const second = await buy();
    expect(second.status).toBe(201);
    expect((await buy()).code).toBe('PAYMENT_PENDING');
    expect(await unlocked()).toBe(0); // not before the approval
    await approve(second.id);
    expect(await purchase()).toEqual({ status: 'approved', canWatch: true, expiresAt: thisYearsEnd() });
    expect(await unlocked()).toBe(16);
    expect(await library()).toHaveLength(1);
    expect((await Payment.findById(first.id))?.status).toBe('approved'); // last year's sale stays in the books
    expect((await buy()).code).toBe('ALREADY_PURCHASED');
  });

  it('does not reopen last year when the second payment is rejected or the access is removed', async () => {
    const first = await buy();
    await approve(first.id);
    await aYearLater();
    const second = await buy();
    await approve(second.id);
    await reject(second.id);
    expect(await unlocked()).toBe(0);
    expect(await purchase()).toMatchObject({ status: 'rejected', canWatch: false });

    const third = await buy();
    expect(third.status).toBe(201);
    await approve(third.id);
    const grant = await Entitlement.findOne({ user: userId });
    await admin.agent.delete(`/api/admin/entitlements/${grant?._id}`).set('x-csrf-token', admin.token).expect(204);
    expect(await unlocked()).toBe(0);
    expect((await Payment.findById(first.id))?.status).toBe('approved');
    expect((await buy()).status).toBe(201);
  });

  it('gives a manual grant one year too, and lets the admin renew it', async () => {
    const itemId = String((await Course.findOne({ slug: COURSE }))?._id);
    const grant = () => admin.post('/api/admin/entitlements', { userId, itemType: 'course', itemId });
    await grant().expect(201);
    expect(await purchase()).toMatchObject({ canWatch: true, expiresAt: thisYearsEnd() });
    await grant().expect(409);
    await aYearLater();
    expect(await unlocked()).toBe(0);
    const ended = (await admin.agent.get(`/api/admin/users/${userId}`).expect(200)).body.data.entitlements[0];
    expect(new Date(ended.expiresAt).getTime()).toBeLessThan(Date.now());
    await grant().expect(201);
    expect(await unlocked()).toBe(16);
    expect(await Entitlement.countDocuments({ user: userId })).toBe(1);
  });

  it('adds a year when a payment is approved while a manual grant is still running', async () => {
    const paid = await buy();
    const itemId = String((await Course.findOne({ slug: COURSE }))?._id);
    await admin.post('/api/admin/entitlements', { userId, itemType: 'course', itemId }).expect(201);
    await approve(paid.id);
    expect((await purchase()).expiresAt).toBe(courseAccessEnd(courseAccessEnd(new Date())).toISOString());
    // Without that payment the granted year is left.
    await reject(paid.id);
    expect(await purchase()).toMatchObject({ canWatch: true, expiresAt: thisYearsEnd() });
  });

  it('keeps access without an end date (customers imported from the old site)', async () => {
    const paid = await buy();
    await approve(paid.id);
    await Entitlement.updateOne({ user: userId }, { $set: { expiresAt: null } });
    await aYearLater();
    expect(await purchase()).toEqual({ status: 'approved', canWatch: true, expiresAt: null });
    expect((await buy()).code).toBe('ALREADY_PURCHASED');
  });
});

it('never ends the access to a book PDF', async () => {
  const paid = await buy('book_pdf');
  await approve(paid.id);
  expect((await Entitlement.findOne({ user: userId }))?.expiresAt).toBeNull();
  await aYearLater();
  expect((await c.agent.get('/api/books/patience-in-life').expect(200)).body.data.purchase.canRead).toBe(true);
  expect((await buy('book_pdf')).code).toBe('ALREADY_PURCHASED');
});

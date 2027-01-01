import { existsSync } from 'node:fs';
import type { Express } from 'express';
import mongoose, { Types } from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Admin } from '../src/models/Admin';
import { AuditLog } from '../src/models/AuditLog';
import { Book } from '../src/models/Book';
import { Consultation } from '../src/models/Consultation';
import { Doctor } from '../src/models/Doctor';
import { Entitlement } from '../src/models/Entitlement';
import { Event } from '../src/models/Event';
import { EventBooking } from '../src/models/EventBooking';
import { ContactMessage, GuidanceRequest, NewsletterSubscriber } from '../src/models/FormSubmissions';
import { Order } from '../src/models/Order';
import { Payment } from '../src/models/Payment';
import { User } from '../src/models/User';
import { outbox } from '../src/services/email/mailer';
import { resolveKey, saveUpload } from '../src/services/storage';
import { hashPassword } from '../src/utils/passwords';
import { csrfAgent, setupTestApp, teardownTestApp } from './helpers';

// Deleting what the website knows about a person: on request (one email address), and after its time.

const ASHA = 'asha@example.com';
const OTHER = 'other@example.com';
const address = { fullName: 'Asha Rao', phone: '9876543210', address: '1 Temple Road', city: 'Mapusa', state: 'Goa', pincode: '403507' };
const FAR = new Date(Date.now() + 30 * 86_400_000);

let app: Express;
let boss: Awaited<ReturnType<typeof csrfAgent>>;
let helper: Awaited<ReturnType<typeof csrfAgent>>;
let passwordHash: string;
let book: Types.ObjectId;
let doctor: Types.ObjectId;

beforeAll(async () => {
  app = await setupTestApp();
  passwordHash = await hashPassword('secret-1');
  const signIn = async (username: string, role: 'admin' | 'superadmin') => {
    await Admin.create({ username, passwordHash, role });
    const agent = await csrfAgent(app);
    await agent.post('/api/admin/auth/login', { username, password: 'secret-1' }).expect(200);
    return agent;
  };
  boss = await signIn('boss', 'superadmin');
  helper = await signIn('helper', 'admin');
  book = (await Book.create({ title: 'Patience', slug: 'patience', author: 'A', cover: '/c.jpg', pricePdf: 10000, priceHardcopy: 20000 }))._id;
  doctor = (await Doctor.create({ name: 'Dr. X', slug: 'dr-x', categories: [{ category: 'physical' }], qualification: 'MD', fee: 50000 }))._id;
});
afterAll(teardownTestApp);
beforeEach(async () => {
  for (const m of [User, Payment, Order, Entitlement, EventBooking, Event, Consultation, ContactMessage, GuidanceRequest, NewsletterSubscriber, AuditLog]) await (m as typeof User).deleteMany({});
  outbox.length = 0;
});

let n = 0;
async function buy(user: Types.ObjectId, over: Record<string, unknown> = {}) {
  n++;
  const screenshot = await saveUpload('private', 'screenshots', { buffer: Buffer.from('x'), mimetype: 'image/png', originalname: 'a.png' });
  return Payment.create({ user, itemType: 'book_pdf', item: book, amount: 10000, upiTransactionId: `TX${n}`, orderNumber: `ORD${n}`, screenshot, status: 'approved', reviewedAt: new Date(), ...over });
}
/** A customer with a record of every kind. */
async function customer(email: string) {
  const user = await User.create({ name: 'Asha Rao', email, passwordHash, emailConfirmed: true, lastLoginAt: new Date(), legacyId: ++n });
  const pdf = await buy(user._id);
  const hard = await buy(user._id, { itemType: 'book_hardcopy', amount: 20000, shippingAddress: address });
  const order = await Order.create({ orderNumber: hard.orderNumber, user: user._id, book, payment: hard._id, amount: 20000, shippingAddress: address, status: 'delivered' });
  await Payment.updateOne({ _id: hard._id }, { order: order._id });
  const gift = await buy(user._id, { amount: 0, screenshot: 'manual-grant', upiTransactionId: `MANUAL-${n}` });
  await Entitlement.create({ user: user._id, itemType: 'book_pdf', item: book, payment: pdf._id });
  const free = await Event.create({ title: 'Free', slug: `free-${n}`, category: 'online', price: 0, startDate: FAR, enrolledCount: 5 });
  const camp = await Event.create({ title: 'Camp', slug: `camp-${n}`, category: 'retreat', price: 50000, startDate: FAR, enrolledCount: 5 });
  const guest = { user: user._id, name: 'Asha Rao', email, phone: '9876543210', status: 'confirmed' as const };
  await EventBooking.create({ ...guest, event: free._id, amount: 0 });
  const seat = await EventBooking.create({ ...guest, event: camp._id, amount: 50000, upiTransactionId: `SEAT${n}` });
  await Consultation.create({ doctor, user: user._id, patientName: 'Child', patientEmail: `child-${n}@example.com`, patientPhone: '9876543210', patientAge: 9, medicalIssue: 'Cough', appointmentDate: FAR, symptoms: 'Cough', consentAccepted: true });
  await ContactMessage.create({ name: 'Asha', email, subject: 'Hi', message: 'Hello' });
  await GuidanceRequest.create({ name: 'Asha', email, preferredMentor: 'any' });
  await NewsletterSubscriber.create({ email });
  return { user, pdf, hard, order, gift, free, camp, seat };
}
/** Everything in the database that belongs to one customer, to compare it before and after. */
const snapshot = async (c: Awaited<ReturnType<typeof customer>>, email: string) =>
  JSON.stringify([
    await User.findById(c.user._id).select('+passwordHash'),
    ...(await Promise.all([Payment, Order, Entitlement, EventBooking, Consultation].map((m) => (m as typeof Payment).find({ user: c.user._id }).sort({ _id: 1 })))),
    ...(await Promise.all([ContactMessage, GuidanceRequest, NewsletterSubscriber].map((m) => (m as typeof ContactMessage).find({ email })))),
    await Event.find({ _id: { $in: [c.free._id, c.camp._id] } }).sort({ _id: 1 }),
  ]);

const find = async (email: string) => (await boss.post('/api/admin/personal-data/find', { email }).expect(200)).body.data;
const erase = (email: string) => boss.post('/api/admin/personal-data/delete', { email });
const NOTHING = { access: 0, screenshots: 0, consultations: 0, messages: 0, newsletter: 0, freeBookings: 0 };

describe('deleting one person', () => {
  it('is only for super admins', async () => {
    await customer(ASHA);
    for (const path of ['find', 'delete', 'old/delete']) await helper.post(`/api/admin/personal-data/${path}`, { email: ASHA }).expect(403);
    await helper.agent.get('/api/admin/personal-data/old').expect(403);
    await boss.post('/api/admin/personal-data/delete', { email: 'asha' }).expect(400);
    expect(await User.countDocuments({ email: ASHA })).toBe(1);
  });

  it('removes everything but the sales records, and touches nobody else', async () => {
    const asha = await customer(ASHA);
    const other = await customer(OTHER);
    const before = await snapshot(other, OTHER);
    const files = [asha.pdf, asha.hard].map((p) => resolveKey('private', p.screenshot));
    expect(files.map((f) => existsSync(f))).toEqual([true, true]);
    await boss.agent.patch(`/api/admin/users/${String(asha.user._id)}`).set('x-csrf-token', boss.token).send({ isActive: true }).expect(200); // logs the address
    const session = await csrfAgent(app);
    await session.post('/api/auth/login', { email: ASHA, password: 'secret-1' }).expect(200);

    const plan = await find(` ${ASHA.toUpperCase()} `);
    expect(plan).toMatchObject({
      email: ASHA,
      account: { id: String(asha.user._id), name: 'Asha Rao' },
      removes: { access: 1, screenshots: 2, consultations: 1, messages: 2, newsletter: 1, freeBookings: 1 },
      keeps: { payments: 2, orders: 1, bookings: 1 },
      open: { payments: 0, orders: 0, bookings: 0 },
    });
    expect((await erase(ASHA).expect(200)).body.data.removes).toEqual(plan.removes);

    // Gone: files, login, and every record that is not a sale.
    expect(files.map((f) => existsSync(f))).toEqual([false, false]);
    await session.agent.get('/api/payments/mine').expect((r) => expect([401, 403]).toContain(r.status));
    await session.post('/api/auth/login', { email: ASHA, password: 'secret-1' }).expect(401);
    expect(await find(ASHA)).toMatchObject({ account: null, removes: NOTHING, keeps: { payments: 0, orders: 0, bookings: 0 } });
    expect(await Payment.exists({ _id: asha.gift._id })).toBeNull();
    expect((await Event.findById(asha.free._id).orFail()).enrolledCount).toBe(4);
    // Neither the address nor the phone number is left anywhere.
    const all = await Promise.all(Object.values(mongoose.connection.collections).map(async (c) => JSON.stringify(await c.find({ $or: [{ user: asha.user._id }, { _id: asha.user._id }, { entity: 'User' }] }).toArray())));
    expect(all.join()).not.toContain(ASHA);
    expect(all.join()).not.toContain('9876543210');

    // Kept for the accounts: what was sold, to whom, and where it was sent.
    const left = await User.findById(asha.user._id).select('+passwordHash +emailTokenHash').orFail();
    expect(left).toMatchObject({ name: 'Asha Rao', isActive: false, email: `deleted-${String(asha.user._id)}@deleted.invalid` });
    expect(left.passwordHash).toBeUndefined();
    expect(await Payment.find({ user: asha.user._id }).sort({ amount: 1 }).distinct('upiTransactionId')).toEqual([asha.pdf.upiTransactionId, asha.hard.upiTransactionId]);
    expect((await Order.findById(asha.order._id).orFail()).shippingAddress).toMatchObject({ fullName: 'Asha Rao', address: '1 Temple Road' });

    expect(await snapshot(other, OTHER)).toBe(before);
    for (const p of [other.pdf, other.hard]) expect(existsSync(resolveKey('private', p.screenshot))).toBe(true);

    // The log says who did it and how much, not whose address it was.
    const log = await AuditLog.findOne({ action: 'personal-data.delete' }).orFail();
    expect(log.details).toMatchObject({ messages: 2, kept: { payments: 2 } });
  });

  it('leaves no way back into the account, and sends no more emails to it', async () => {
    const asha = await customer(ASHA);
    const id = String(asha.user._id);
    await erase(ASHA).expect(200);
    const patch = (url: string, body: object) => boss.agent.patch(`/api/admin${url}`).set('x-csrf-token', boss.token).send(body);
    await patch(`/users/${id}`, { isActive: true }).expect(404);
    await boss.post('/api/admin/entitlements', { userId: id, itemType: 'book_pdf', itemId: String(book) }).expect(404);
    expect((await boss.agent.get('/api/admin/users').expect(200)).body.total).toBe(0);
    expect((await boss.agent.get(`/api/admin/users/${id}`).expect(200)).body.data.deletedAt).toBeTruthy();
    await patch(`/event-bookings/${String(asha.seat._id)}`, { status: 'cancelled' }).expect(200);
    await boss.post(`/api/admin/payments/${String(asha.pdf._id)}/reject`, { reason: 'Refunded' }).expect(200);
    expect(outbox).toEqual([]);
    // The address can be used for a new account.
    const fresh = await csrfAgent(app);
    await fresh.post('/api/auth/register', { name: 'Asha Rao', email: ASHA, password: 'secret-2', confirmPassword: 'secret-2' }).expect((r) => expect(r.status).toBeLessThan(300));
    expect(await User.countDocuments({ email: ASHA })).toBe(1);
  });

  it('waits until payments, orders and bookings are finished', async () => {
    const asha = await customer(ASHA);
    for (const [model, id, open, done, name] of [
      [Payment, asha.pdf._id, 'pending', 'approved', 'payments'],
      [Order, asha.order._id, 'shipped', 'delivered', 'orders'],
      [EventBooking, asha.seat._id, 'pending', 'confirmed', 'bookings'],
    ] as const) {
      const set = (status: string) => (model as typeof Payment).updateOne({ _id: id }, { status } as object);
      await set(open);
      expect((await find(ASHA)).open).toEqual({ payments: 0, orders: 0, bookings: 0, [name]: 1 });
      expect((await erase(ASHA).expect(409)).body.error.code).toBe('DATA_IN_USE');
      await set(done);
    }
    // Nothing was deleted, and the customer can still log in.
    expect((await find(ASHA)).removes).toMatchObject({ screenshots: 2, messages: 2 });
    expect((await User.findById(asha.user._id).orFail()).isActive).toBe(true);
  });

  it('deletes an account without purchases completely', async () => {
    const user = await User.create({ name: 'New', email: ASHA, passwordHash });
    await erase(ASHA).expect(200);
    expect(await User.exists({ _id: user._id })).toBeNull();
    await erase(ASHA).expect(404);
  });

  it('finds people without an account by their address', async () => {
    const other = await customer(OTHER);
    await ContactMessage.create({ name: 'Asha', email: ASHA, subject: 'Hi', message: 'Hello' });
    // From the old site (no account), and a consultation that a relative asked for.
    await EventBooking.create({ event: other.camp._id, name: 'Asha', email: ASHA, phone: '9876543210', amount: 50000, upiTransactionId: 'OLD1', status: 'confirmed' });
    await Consultation.create({ doctor, user: other.user._id, patientName: 'Asha', patientEmail: ASHA, patientPhone: '9876543210', patientAge: 60, medicalIssue: 'Pain', appointmentDate: FAR, symptoms: 'Pain', consentAccepted: true });
    const before = await EventBooking.countDocuments({ user: other.user._id });
    expect(await find(ASHA)).toMatchObject({ account: null, removes: { ...NOTHING, consultations: 1, messages: 1 }, keeps: { payments: 0, orders: 0, bookings: 1 } });
    await erase(ASHA).expect(200);
    expect(await Consultation.countDocuments({})).toBe(1);
    expect(await ContactMessage.countDocuments({})).toBe(1);
    expect(await EventBooking.findOne({ upiTransactionId: 'OLD1' })).toMatchObject({ name: 'Asha', email: 'deleted@deleted.invalid', phone: '0000000000' });
    expect(await EventBooking.countDocuments({ user: other.user._id })).toBe(before);
  });
});

it('deletes old consultation requests, messages and newsletter addresses that were switched off', async () => {
  const user = (await User.create({ name: 'A', email: ASHA }))._id;
  const ago = (years: number, days: number) => new Date(new Date().setUTCFullYear(new Date().getUTCFullYear() - years) + days * 86_400_000);
  for (const createdAt of [ago(3, -2), ago(3, 2)]) await Consultation.create({ doctor, user, patientName: 'A', patientEmail: ASHA, patientPhone: '9876543210', patientAge: 30, medicalIssue: 'x', appointmentDate: createdAt, symptoms: 'x', consentAccepted: true, createdAt });
  for (const createdAt of [ago(1, -2), ago(1, 2)]) {
    await ContactMessage.create({ name: 'A', email: ASHA, subject: 's', message: 'm', createdAt });
    await GuidanceRequest.create({ name: 'A', email: ASHA, preferredMentor: 'any', createdAt });
  }
  await NewsletterSubscriber.create([{ email: ASHA, isActive: false }, { email: OTHER }]);
  const due = { consultations: 1, messages: 2, newsletter: 1 };
  expect((await boss.agent.get('/api/admin/personal-data/old').expect(200)).body.data).toEqual(due);
  expect((await boss.post('/api/admin/personal-data/old/delete').expect(200)).body.data).toEqual(due);
  expect((await boss.agent.get('/api/admin/personal-data/old').expect(200)).body.data).toEqual({ consultations: 0, messages: 0, newsletter: 0 });
  expect([await Consultation.countDocuments(), await ContactMessage.countDocuments(), await GuidanceRequest.countDocuments(), await NewsletterSubscriber.countDocuments()]).toEqual([1, 1, 1, 1]);
});

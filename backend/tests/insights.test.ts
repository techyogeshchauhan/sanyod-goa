import type { Express } from 'express';
import { Types } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Admin } from '../src/models/Admin';
import { AuditLog } from '../src/models/AuditLog';
import { Book } from '../src/models/Book';
import { Course } from '../src/models/Course';
import { Entitlement } from '../src/models/Entitlement';
import { Event } from '../src/models/Event';
import { EventBooking, type EventBookingAttrs } from '../src/models/EventBooking';
import { Payment, type PaymentAttrs } from '../src/models/Payment';
import { User } from '../src/models/User';
import { VisitDay } from '../src/models/VisitDay';
import { seedBooks, seedCourses, seedCourseVideos } from '../src/scripts/seed';
import { kpiPeriods, loadKpis } from '../src/services/kpis';
import { hasEntitlement } from '../src/services/purchases';
import { addDays, indiaDay } from '../src/shared/utils/dates';
import { csvLine } from '../src/utils/csv';
import { hashPassword } from '../src/utils/passwords';
import { csrfAgent, seedUpcomingEvents, setupTestApp, teardownTestApp } from './helpers';

// Key figures, figures of every section, search, access list, announcement and downloads of the admin panel.

let app: Express;
let user: Types.ObjectId;
let book: Types.ObjectId;
let course: Types.ObjectId;
let event: Types.ObjectId;
let n = 0;

beforeAll(async () => {
  app = await setupTestApp();
  await seedCourses();
  await seedCourseVideos();
  await seedBooks();
  await seedUpcomingEvents();
  await Admin.create({ username: 'chief', passwordHash: await hashPassword('chief-pass-1'), role: 'superadmin' });
  await Admin.create({ username: 'helper', passwordHash: await hashPassword('helper-pass-1'), role: 'admin' });
  book = (await Book.findOne().orFail())._id;
  course = (await Course.findOne().orFail())._id;
  event = (await Event.findOne().orFail())._id;
});
afterAll(teardownTestApp);

beforeEach(async () => {
  await Promise.all([User, Payment, EventBooking, Entitlement, VisitDay, AuditLog].map((m) => (m as typeof User).deleteMany({})));
  user = (await User.create({ name: 'Asha Naik', email: 'asha@example.com' }))._id;
});

async function login(username: 'chief' | 'helper') {
  const c = await csrfAgent(app);
  await c.post('/api/admin/auth/login', { username, password: `${username}-pass-1` }).expect(200);
  return {
    get: (url: string) => c.agent.get(`/api/admin${url}`),
    send: (method: 'put' | 'patch', url: string, body: object) => c.agent[method](`/api/admin${url}`).set('x-csrf-token', c.token).send(body),
  };
}

/** Mongoose never changes createdAt, so this writes past it. */
const registeredAt = (at: string) => User.collection.updateOne({ _id: user }, { $set: { createdAt: new Date(at) } });

type PaymentFields = Partial<Omit<PaymentAttrs, 'reviewedAt'>> & { reviewedAt?: Date | null };
/** A payment that came in at `at` and was accepted two hours later. */
async function paid(at: string, fields: PaymentFields = {}) {
  n += 1;
  const createdAt = new Date(at);
  const { reviewedAt = new Date(createdAt.getTime() + 2 * 3_600_000), ...rest } = fields;
  return Payment.create({
    user,
    itemType: 'book_pdf',
    item: book,
    amount: 10_000,
    upiTransactionId: `T${n}`,
    screenshot: 'x',
    orderNumber: `ORD${n}`,
    status: 'approved',
    createdAt,
    ...(reviewedAt ? { reviewedAt } : {}),
    ...(rest.itemType === 'book_hardcopy' ? { shippingAddress: { fullName: 'Asha Naik', phone: '9876543210', address: '1 Main Road', city: 'Panaji', state: 'Goa', pincode: '403001' } } : {}),
    ...rest,
  });
}
const booked = (at: string, status: EventBookingAttrs['status'], amount = 50_000) => {
  n += 1;
  return EventBooking.create({ event, name: 'Ravi', email: 'ravi@example.com', phone: '9876543210', amount, upiTransactionId: `B${n}`, status, createdAt: new Date(at), reviewedAt: new Date(at) });
};

describe('periods', () => {
  const now = new Date('2026-12-31T09:30:00+05:30');

  it('splits the time into days, weeks and calendar months', () => {
    const week = kpiPeriods('7d', now);
    expect(week.periods).toHaveLength(7);
    expect(week.days).toEqual({ from: '2026-12-25', to: '2026-12-31' });
    expect(week.before).toEqual({ from: '2026-12-18', to: '2026-12-24' });
    const quarter = kpiPeriods('90d', now);
    expect(quarter.periods).toHaveLength(13);
    expect(quarter.periods.at(-1)).toEqual({ from: '2026-12-25', to: '2026-12-31' });
    const year = kpiPeriods('12m', new Date('2026-06-15T12:00:00+05:30'));
    expect(year.periods).toHaveLength(12);
    expect(year.periods[0]).toEqual({ from: '2025-07-01', to: '2025-07-31' });
    expect(year.periods.at(-1)).toEqual({ from: '2026-06-01', to: '2026-06-15' });
    expect(year.before).toEqual({ from: '2024-07-01', to: '2025-06-15' });
  });

  it('compares with the time before only up to the same time of day', () => {
    expect(kpiPeriods('7d', now).beforeEnd).toEqual(new Date('2026-12-24T09:30:00+05:30'));
    expect(kpiPeriods('12m', now).beforeEnd).toEqual(new Date('2025-12-31T09:30:00+05:30'));
  });

  it('uses the day in India, and gives leap days a day to compare with', () => {
    expect(kpiPeriods('7d', new Date('2026-12-30T20:00:00Z')).days.to).toBe('2026-12-31');
    const leap = kpiPeriods('12m', new Date('2028-02-29T12:00:00+05:30'));
    expect(leap.before).toEqual({ from: '2026-03-01', to: '2027-03-01' });
    expect(leap.periods).toHaveLength(12);
  });
});

describe('key figures', () => {
  const now = new Date('2026-12-31T18:00:00+05:30');

  it('counts accepted money once, on the day it was accepted', async () => {
    await registeredAt('2026-01-01');
    await paid('2026-12-30T17:00:00+05:30'); //                                               accepted 30 December
    await paid('2026-12-29T23:00:00+05:30', { itemType: 'book_hardcopy', amount: 30_000 }); // accepted after midnight, 30 December
    await paid('2026-12-28T10:00:00+05:30', { itemType: 'course', item: course, amount: 90_000 });
    await booked('2026-12-27T10:00:00+05:30', 'confirmed');
    // None of these brought money in.
    await paid('2026-12-29T10:00:00+05:30', { status: 'pending', reviewedAt: null });
    await paid('2026-12-29T10:00:00+05:30', { status: 'rejected' });
    await paid('2026-12-29T10:00:00+05:30', { amount: 0, upiTransactionId: 'MANUAL-1' });
    await booked('2026-12-27T10:00:00+05:30', 'pending');
    await booked('2026-12-27T10:00:00+05:30', 'confirmed', 0);
    // The week before: one within the same time of day, one later than it.
    await paid('2026-12-24T12:00:00+05:30', { amount: 20_000 });
    await paid('2026-12-24T17:30:00+05:30', { amount: 70_000 });

    const k = await loadKpis('7d', now);
    expect(k.now).toMatchObject({ revenue: 180_000, sales: 4, averageSale: 45_000, newUsers: 0 });
    expect(k.before).toMatchObject({ revenue: 20_000, sales: 1, averageSale: 20_000 });
    expect(k.periods.map((p) => p.revenue)).toEqual([0, 0, 50_000, 90_000, 0, 40_000, 0]);
    expect(k.sources).toEqual([
      { source: 'book_pdf', revenue: 10_000, sales: 1 },
      { source: 'book_hardcopy', revenue: 30_000, sales: 1 },
      { source: 'course', revenue: 90_000, sales: 1 },
      { source: 'programme', revenue: 50_000, sales: 1 },
    ]);
    // Both formats of the book count together.
    expect(k.top.map((t) => [t.kind, t.revenue, t.sales])).toEqual([['course', 90_000, 1], ['programme', 50_000, 1], ['book', 40_000, 2]]);
    expect(k.top.every((t) => t.title && t.title !== '(deleted item)')).toBe(true);
    expect(k.allTime).toEqual({ revenue: 270_000, sales: 6 });
  });

  it('measures the review time without gifts, taken-back access and records of the old site', async () => {
    const at = '2026-12-30T08:00:00+05:30';
    await paid(at); // 2 hours
    await paid(at, { status: 'rejected', reviewedAt: new Date('2026-12-30T14:00:00+05:30') }); // 6 hours
    await paid(at, { upiTransactionId: 'MANUAL-2', amount: 0, reviewedAt: new Date('2026-12-31T08:00:00+05:30') });
    await paid(at, { status: 'rejected', rejectionReason: 'Access revoked by admin', reviewedAt: new Date('2026-12-31T08:00:00+05:30') });
    await paid(at, { reviewedAt: new Date(at) });
    expect((await loadKpis('7d', now)).now.reviewHours).toBe(4);
    await Payment.deleteMany({});
    expect((await loadKpis('7d', now)).now).toMatchObject({ reviewHours: null, averageSale: null, sales: 0 });
  });

  it('compares nothing with a time the site was not running yet', async () => {
    await registeredAt('2026-12-26T10:00:00+05:30');
    await VisitDay.create([{ _id: '2026-12-20', visitors: 5, newVisitors: 5 }, { _id: '2026-12-30', visitors: 7, newVisitors: 2 }]);
    const k = await loadKpis('7d', now);
    expect(k.now).toMatchObject({ newUsers: 1, visits: 7 });
    expect(k.before).toMatchObject({ revenue: null, sales: null, averageSale: null, newUsers: null, visits: null, reviewHours: null });
    await VisitDay.create({ _id: '2026-12-10', visitors: 1, newVisitors: 1 });
    expect((await loadKpis('7d', now)).before).toMatchObject({ revenue: null, visits: 5 });
  });

  it('is for admins only', async () => {
    for (const path of ['/kpis', '/sections', '/search?q=asha', '/entitlements', '/announcement', '/export/users']) {
      expect((await request(app).get(`/api/admin${path}`)).status, path).toBe(401);
    }
    const helper = await login('helper');
    expect((await helper.get('/kpis?range=12m').expect(200)).body.data.periods).toHaveLength(12);
    expect((await helper.get('/kpis').expect(200)).body.data.range).toBe('30d');
    await helper.get('/kpis?range=99d').expect(400);
  });
});

describe('figures of every section, and search', () => {
  it('counts each section', async () => {
    const today = new Date();
    await paid(today.toISOString(), { status: 'pending', reviewedAt: null });
    await paid(today.toISOString(), { reviewedAt: today });
    await Entitlement.create({ user, itemType: 'course', item: course, payment: new Types.ObjectId(), expiresAt: new Date(Date.now() + 5 * 86_400_000) });
    const { data } = (await (await login('helper')).get('/sections').expect(200)).body;
    expect(data.payments).toMatchObject({ waiting: 1, approved30: 1, received30: 10_000, rejected30: 0 });
    expect(data.payments.oldestWaiting).toBe(today.toISOString());
    expect(data.books).toMatchObject({ published: await Book.countDocuments({ isPublished: true }), hidden: 0, sold30: 1 });
    expect(data.courses.published + data.courses.hidden).toBe(await Course.countDocuments());
    expect(data.events.upcoming + data.events.anytime + data.events.past + data.events.hidden).toBe(await Event.countDocuments());
    expect(data.users).toMatchObject({ total: 1, new30: 1, inactive: 0 });
    expect(data.access).toEqual({ active: 1, endingSoon: 1, ended: 0 });
    expect(data.announcement).toBe('off');
    expect(data).not.toHaveProperty('admins');
  });

  it('finds customers, payments and content, and takes special characters literally', async () => {
    const payment = await paid(new Date().toISOString(), { upiTransactionId: '412345678901' });
    const c = await login('helper');
    const find = async (q: string) => (await c.get(`/search?q=${encodeURIComponent(q)}`).expect(200)).body.data as { kind: string; title: string; find: string }[];
    expect(await find('ASHA')).toMatchObject([{ kind: 'user', title: 'Asha Naik', find: 'asha@example.com' }]);
    expect(await find('41234567')).toMatchObject([{ kind: 'payment', title: payment.orderNumber }]);
    const title = (await Course.findById(course).orFail()).title;
    expect((await find(title)).some((h) => h.kind === 'course' && h.title === title)).toBe(true);
    expect(await find('.*')).toEqual([]);
    await c.get('/search?q=a').expect(400);
  });
});

describe('access', () => {
  const day = 86_400_000;
  it('lists who can open what, filtered by when it ends', async () => {
    const other = (await User.create({ name: 'Rohan Desai', email: 'rohan@example.com' }))._id;
    const gift = await paid(new Date().toISOString(), { amount: 0, upiTransactionId: 'MANUAL-9' });
    await Entitlement.create([
      { user, itemType: 'book_pdf', item: book, payment: gift._id },
      { user, itemType: 'course', item: course, payment: new Types.ObjectId(), expiresAt: new Date(Date.now() + 10 * day) },
      { user: other, itemType: 'course', item: course, payment: new Types.ObjectId(), expiresAt: new Date(Date.now() - day) },
    ]);
    const c = await login('helper');
    const list = async (query: string) => (await c.get(`/entitlements?${query}`).expect(200)).body as { data: { user: { name: string }; itemType: string; isGift: boolean }[]; total: number };
    expect((await list('')).total).toBe(3);
    expect((await list('status=active')).data).toHaveLength(2);
    expect((await list('status=ending')).data).toMatchObject([{ user: { name: 'Asha Naik' }, itemType: 'course', isGift: false }]);
    expect((await list('status=ended')).data).toMatchObject([{ user: { name: 'Rohan Desai' } }]);
    expect((await list('itemType=book_pdf')).data).toMatchObject([{ isGift: true }]);
    expect((await list('q=rohan')).total).toBe(1);
    await c.get('/entitlements?status=other').expect(400);
  });

  it('changes the last day: open until its end in India', async () => {
    const grant = await Entitlement.create({ user, itemType: 'course', item: course, payment: new Types.ObjectId(), expiresAt: new Date(Date.now() - day) });
    expect(await hasEntitlement(String(user), 'course', course)).toBe(false);
    const c = await login('helper');
    const today = indiaDay();
    const saved = await c.send('patch', `/entitlements/${grant.id}`, { lastDay: today }).expect(200);
    expect(saved.body.data.expiresAt).toBe(`${today}T18:29:59.999Z`);
    expect(await hasEntitlement(String(user), 'course', course)).toBe(true);
    const past = await c.send('patch', `/entitlements/${grant.id}`, { lastDay: addDays(today, -1) }).expect(400);
    expect(past.body.error.fields.lastDay).toContain('today or a later day');
    await c.send('patch', `/entitlements/${grant.id}`, { lastDay: '2027-02-30' }).expect(400);
    expect((await c.send('patch', `/entitlements/${grant.id}`, { lastDay: null }).expect(200)).body.data.expiresAt).toBeNull();
    expect(await AuditLog.countDocuments({ action: 'entitlement.extend', adminUsername: 'helper' })).toBe(2);
    await c.send('patch', `/entitlements/${new Types.ObjectId().toHexString()}`, { lastDay: null }).expect(404);
  });
});

describe('announcement', () => {
  const form = { enabled: true, text: 'Camp on Sunday', linkText: 'Book', linkUrl: '/programs', i18n: { hi: { text: 'रविवार को शिविर', linkText: 'बुक करें' }, en: { text: 'Camp on Sunday', linkText: 'Book' } }, startDay: '', endDay: '' };
  const shown = async () => (await request(app).get('/api/settings/public').expect(200)).body.data.announcement;

  it('shows on the website between its first and last day', async () => {
    const c = await login('helper'); // every admin, not only super admins
    const put = (over: object) => c.send('put', '/announcement', { ...form, ...over });
    const today = indiaDay();
    expect((await put({}).expect(200)).body.data.state).toBe('on');
    const first = await shown();
    expect(first).toMatchObject({ text: 'Camp on Sunday', linkText: 'Book', linkUrl: '/programs', i18n: { hi: { text: 'रविवार को शिविर' } } });
    expect((await put({ startDay: today, endDay: today }).expect(200)).body.data.state).toBe('on');
    expect((await shown()).id).not.toBe(first.id); // visitors who closed the first one see the new one
    for (const [over, state] of [[{ startDay: addDays(today, 1) }, 'scheduled'], [{ endDay: addDays(today, -1) }, 'ended'], [{ enabled: false }, 'off']] as const) {
      expect((await put(over).expect(200)).body.data.state).toBe(state);
      expect(await shown(), state).toBeNull();
    }
  });

  it('refuses unsafe links and half-filled forms', async () => {
    const c = await login('helper');
    const errors = async (over: object) => (await c.send('put', '/announcement', { ...form, ...over }).expect(400)).body.error.fields as Record<string, string>;
    for (const linkUrl of ['javascript:alert(1)', '//evil.example', '/\\evil.example', 'programs', 'data:text/html,x']) expect(await errors({ linkUrl }), linkUrl).toHaveProperty('linkUrl');
    expect(await errors({ text: '' })).toHaveProperty('text');
    expect(await errors({ linkText: '' })).toHaveProperty('linkText');
    expect(await errors({ linkUrl: '' })).toHaveProperty('linkUrl');
    expect(await errors({ startDay: '2027-02-02', endDay: '2027-02-01' })).toHaveProperty('endDay');
    await c.send('put', '/announcement', { ...form, linkUrl: 'https://example.com/a' }).expect(200);
  });
});

describe('downloads', () => {
  it('writes cells that Excel shows as they are and never runs', () => {
    expect(csvLine(['a,b', 'say "hi"', 12.5, null, undefined, ''])).toBe('"a,b","say ""hi""",12.5,,,');
    for (const evil of ['=1+1', '+1', '-1', '@SUM(A1)', '\t=1', ' =1', '\r=1']) expect(csvLine([evil]).replace(/^"/, '')).toMatch(/^'/);
    expect(csvLine(['412345678901', '9876543210', '403001'])).toBe('"=""412345678901""",9876543210,403001');
  });

  it('holds the filtered list for the chosen days in India, and is logged', async () => {
    await User.updateOne({ _id: user }, { $set: { name: '=HYPERLINK("http://evil")' } });
    await paid('2026-04-01T00:30:00+05:30', { upiTransactionId: '412345678901', amount: 49_950 }); // still 31 March in UTC
    await paid('2026-03-31T23:30:00+05:30');
    await paid('2026-04-10T10:00:00+05:30', { status: 'rejected' });
    const c = await login('helper');
    const res = await c.get('/export/payments?from=2026-04-01&to=2026-04-30&status=approved').expect(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toBe('attachment; filename="payments-2026-04-01-2026-04-30.csv"');
    expect(res.text.startsWith('\uFEFFOrder,Received,Customer')).toBe(true);
    const lines = res.text.trim().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('2026-04-01 00:30');
    expect(lines[1]).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(lines[1]).toContain(',499.5,"=""412345678901""",');
    expect(await AuditLog.findOne({ action: 'export.download' }).lean()).toMatchObject({ entity: 'payments', details: { rows: 1, from: '2026-04-01' } });
  });

  it('works for every list', async () => {
    await booked('2026-04-10T10:00:00+05:30', 'confirmed');
    const c = await login('helper');
    for (const [kind, rows] of [['orders', 0], ['bookings', 1], ['consultations', 0], ['users', 1], ['payments', 0]] as const) {
      const res = await c.get(`/export/${kind}`).expect(200);
      expect(res.text.trim().split('\r\n'), kind).toHaveLength(rows + 1);
    }
    await c.get('/export/admins').expect(400);
    await c.get('/export/users?from=2026-13-01').expect(400);
  });
});

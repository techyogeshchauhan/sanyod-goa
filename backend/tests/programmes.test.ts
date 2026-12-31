import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Admin } from '../src/models/Admin';
import { Doctor } from '../src/models/Doctor';
import { Event } from '../src/models/Event';
import { EventBooking } from '../src/models/EventBooking';
import { getSettings } from '../src/models/Settings';
import { eventBookingEmail } from '../src/services/email/templates/orders';
import { SHIPPING_STATES } from '../src/shared/constants';
import type { AdminBooking, AdminEvent, AdminTopic } from '../src/shared/types/admin';
import type { EventBookingSummary, EventDetailResponse } from '../src/shared/types/catalog';
import { hasPassed, startOfTodayInIndia } from '../src/shared/utils/dates';
import { hashPassword } from '../src/utils/passwords';
import { csrfAgent, setupTestApp, teardownTestApp } from './helpers';

let app: Express;
type Client = Awaited<ReturnType<typeof csrfAgent>>;
let customer: Client;
let admin: Client;
const DAY = 86_400_000;
/** Midnight UTC of a calendar day in India, as the admin form stores start dates. */
const day = (offset: number) => new Date(`${new Date(Date.now() + 5.5 * 3_600_000 + offset * DAY).toISOString().slice(0, 10)}T00:00:00.000Z`);

beforeAll(async () => {
  app = await setupTestApp();
  const settings = await getSettings();
  settings.upiIdDefault = 'test@upi';
  await settings.save();
  await Event.create(
    [
      { slug: 'yesterday', startDate: day(-1) },
      { slug: 'today', startDate: day(0) },
      { slug: 'tomorrow', startDate: day(1) },
      { slug: 'anytime', startDate: null },
      { slug: 'draft', startDate: day(1), isPublished: false },
    ].map((e) => ({ title: e.slug, category: 'seminar', price: 10_000, ...e }) as const),
  );
  customer = await newCustomer('yogi');
  await Admin.create({ username: 'editor', passwordHash: await hashPassword('editor-pass-1'), role: 'admin' });
  admin = await csrfAgent(app);
  await admin.post('/api/admin/auth/login', { username: 'editor', password: 'editor-pass-1' }).expect(200);
});

async function newCustomer(name: string): Promise<Client> {
  const c = await csrfAgent(app);
  await c.post('/api/auth/register', { name, email: `${name}@example.com`, password: 'secret123' }).expect(200);
  await c.post('/api/auth/login', { email: `${name}@example.com`, password: 'secret123' }).expect(200);
  return c;
}

afterAll(async () => {
  await teardownTestApp();
});

const book = (eventSlug: string) =>
  customer.post('/api/event-bookings', { eventSlug, name: 'Yogi', email: 'yogi@example.com', phone: '9876543210', upiTransactionId: `UTR-${eventSlug}-01` });

describe('programmes whose date has passed', () => {
  it('are no longer listed; those of today, later days and any time are', async () => {
    const res = await customer.agent.get('/api/events').expect(200);
    expect(res.body.data.map((e: { slug: string }) => e.slug).sort()).toEqual(['anytime', 'today', 'tomorrow']);
  });

  it('can no longer be booked, and nothing is saved', async () => {
    const res = await book('yesterday').expect(409);
    expect(res.body.error.code).toBe('EVENT_PASSED');
    expect(await EventBooking.countDocuments()).toBe(0);
    for (const slug of ['today', 'tomorrow', 'anytime']) await book(slug).expect(201);
  });
});

describe('the page of a programme', () => {
  const page = async (slug: string, c?: Client) => (await (c ? c.agent.get(`/api/events/${slug}`) : request(app).get(`/api/events/${slug}`)).expect(200)).body.data as EventDetailResponse;
  const bookings = async (c: Client) => (await c.agent.get('/api/event-bookings').expect(200)).body.data as EventBookingSummary[];
  const reserve = (c: Client, eventSlug: string, extra: Record<string, string> = {}) => c.post('/api/event-bookings', { eventSlug, name: 'Yogi', email: 'yogi@example.com', phone: '9876543210', ...extra });
  function save(fields: Record<string, unknown>, id?: string) {
    let r = admin.agent[id ? 'patch' : 'post'](`/api/admin/events${id ? `/${id}` : ''}`).set('x-csrf-token', admin.token);
    for (const [k, v] of Object.entries({ category: 'online', price: '0', isPublished: 'true', ...fields })) r = r.field(k, typeof v === 'string' ? v : JSON.stringify(v));
    return r;
  }
  const create = async (fields: Record<string, unknown>) => (await save(fields).expect(201)).body.data as AdminEvent;
  const setStatus = (id: string, status: string) => admin.agent.patch(`/api/admin/event-bookings/${id}`).set('x-csrf-token', admin.token).send({ status, notify: false }).expect(200);
  const LINK = 'https://meet.example.com/abc-123';

  it('is public, in both languages, and its topics link back to it', async () => {
    const topic = (await admin.agent.post('/api/admin/topics').set('x-csrf-token', admin.token).field({ section: 'health', kind: 'topic', title: 'Mental health', isPublished: 'true' }).expect(201)).body.data as AdminTopic;
    await Doctor.create({ slug: 'dr-a', name: 'A', fee: 100, categories: [{ category: 'mental' }], topics: [topic.id] });
    const event = await create({ title: 'Calm Mind', price: '100', details: '## Day one', topicIds: [topic.id], joinUrl: LINK, i18n: { hi: { title: 'शांत मन', details: '## पहला दिन' }, en: { title: 'Calm Mind' } } });
    expect(event).toMatchObject({ details: '## Day one', topicIds: [topic.id], joinUrl: LINK });

    const shown = await page('calm-mind');
    expect(shown).toMatchObject({
      event: { slug: 'calm-mind', details: '## Day one', i18n: { hi: { details: '## पहला दिन' } }, topics: [{ section: 'health', slug: 'mental-health', title: 'Mental health' }] },
      payTo: { upiId: 'test@upi' },
      state: 'open',
      booking: null,
    });
    const list = (await request(app).get('/api/events').expect(200)).body.data;
    expect(list.map((e: { slug: string }) => e.slug)).toContain('calm-mind');
    const health = (await request(app).get('/api/topics/health/mental-health').expect(200)).body.data;
    expect(health).toMatchObject({ events: [{ slug: 'calm-mind' }], doctors: [{ slug: 'dr-a' }] });
    // Neither the joining link nor, in lists, the long text and the UPI ID are sent to visitors.
    expect(JSON.stringify([shown, list, health])).not.toContain(LINK);
    expect(JSON.stringify([list, health])).not.toMatch(/test@upi|Day one|पहला दिन/);

    expect(await page('yesterday')).toMatchObject({ state: 'closed' });
    await request(app).get('/api/events/draft').expect(404);
    await request(app).get('/api/events/unknown').expect(404);

    await admin.agent.delete(`/api/admin/topics/${topic.id}`).set('x-csrf-token', admin.token).expect(204);
    expect((await Event.findById(event.id))?.topics).toEqual([]);
    expect((await Doctor.findOne({ slug: 'dr-a' }))?.topics).toEqual([]);
  });

  it('needs a login and, when it has a price, a transaction ID to book', async () => {
    const visitor = await csrfAgent(app);
    await reserve(visitor, 'calm-mind', { upiTransactionId: 'UTR-VISITOR-1' }).expect(401);
    const res = await reserve(customer, 'calm-mind').expect(400);
    expect(res.body.error.fields).toHaveProperty('upiTransactionId');
    expect(await EventBooking.countDocuments({ name: 'Yogi', upiTransactionId: null })).toBe(0);
  });

  it('shows the joining link only once the booking is confirmed', async () => {
    const paid = await reserve(customer, 'calm-mind', { upiTransactionId: 'UTR-CALM-0001' }).expect(201);
    expect(paid.body.data).toMatchObject({ status: 'pending', message: 'Booking details submitted successfully!' });
    const mine = async () => (await bookings(customer)).find((b) => b.eventSlug === 'calm-mind');
    expect((await page('calm-mind', customer)).booking).toMatchObject({ status: 'pending', joinUrl: null });
    expect(await mine()).toMatchObject({ status: 'pending', joinUrl: null });

    await setStatus(paid.body.data.id, 'confirmed');
    expect((await page('calm-mind', customer)).booking).toMatchObject({ status: 'confirmed', joinUrl: LINK });
    expect(await mine()).toMatchObject({ status: 'confirmed', joinUrl: LINK, i18n: { hi: { eventTitle: 'शांत मन' } } });
    const other = await newCustomer('other');
    expect((await page('calm-mind', other)).booking).toBeNull();

    await setStatus(paid.body.data.id, 'cancelled');
    expect((await page('calm-mind', customer)).booking).toBeNull();
    expect(await mine()).toMatchObject({ status: 'cancelled', joinUrl: null });
  });

  it('free: books without payment, one seat per account, while there are seats', async () => {
    const event = await create({ title: 'Free Talk', capacity: '2', joinUrl: LINK });
    const [first, second, third] = await Promise.all(['one', 'two', 'three'].map(newCustomer)) as [Client, Client, Client];
    const booked = await reserve(first, 'free-talk').expect(201);
    expect(booked.body.data).toMatchObject({ status: 'confirmed', message: 'Your seat is confirmed!' });
    expect((await page('free-talk', first)).booking).toMatchObject({ status: 'confirmed', joinUrl: LINK });
    expect((await reserve(first, 'free-talk').expect(409)).body.error.code).toBe('ALREADY_BOOKED');
    await reserve(second, 'free-talk').expect(201); // two bookings without a transaction ID don't clash
    expect(await page('free-talk', third)).toMatchObject({ state: 'full', booking: null, event: { enrolledCount: 2 } });
    expect((await reserve(third, 'free-talk').expect(409)).body.error.code).toBe('EVENT_FULL');

    const list = (await admin.agent.get(`/api/admin/event-bookings?eventId=${event.id}`).expect(200)).body.data as AdminBooking[];
    expect(list.map((b) => [b.amount, b.upiTransactionId, b.status])).toEqual([[0, '', 'confirmed'], [0, '', 'confirmed']]);
    // A cancelled seat is free again, and an admin can confirm the booking again.
    await setStatus(list[0]!.id, 'cancelled');
    await reserve(third, 'free-talk').expect(201);
    await setStatus(list[0]!.id, 'confirmed');
  });

  it('free: two clicks at the same moment never give two seats', async () => {
    await create({ title: 'Double Click' });
    const results = await Promise.all([reserve(customer, 'double-click'), reserve(customer, 'double-click')]);
    expect(results.filter((r) => r.status === 201).length).toBeLessThanOrEqual(1);
    const event = await Event.findOne({ slug: 'double-click' });
    expect(await EventBooking.countDocuments({ event: event?._id })).toBe(results.filter((r) => r.status === 201).length);
  });

  it('accepts a customer who has already paid, even when the last seat is gone', async () => {
    await create({ title: 'Small Camp', price: '100', capacity: '1' });
    const [a, b] = (await Promise.all(['four', 'five'].map(newCustomer))) as [Client, Client];
    await reserve(a, 'small-camp', { upiTransactionId: 'UTR-SMALL-0001' }).expect(201);
    expect((await page('small-camp', b)).state).toBe('full');
    await reserve(b, 'small-camp', { upiTransactionId: 'UTR-SMALL-0002' }).expect(201);
  });

  it('refuses a joining link that is not a full https address; an edit without the field keeps it', async () => {
    for (const joinUrl of ['meet.example.com/x', 'http://meet.example.com/x', 'javascript:alert(1)']) {
      expect((await save({ title: 'Bad link', joinUrl }).expect(400)).body.error.fields).toHaveProperty('joinUrl');
    }
    const event = await create({ title: 'Keeps link', joinUrl: LINK });
    expect((await save({ title: 'Keeps link', price: '50' }, event.id).expect(200)).body.data).toMatchObject({ joinUrl: LINK, price: 5000 });
    expect((await save({ title: 'Keeps link', joinUrl: '' }, event.id).expect(200)).body.data.joinUrl).toBe('');
  });

  it('sends the joining link only in the confirmation email', () => {
    const mail = { to: 'a@example.com', name: 'A', lang: 'en' as const, eventTitle: 'Talk', dateText: '', timeText: '', location: '', joinUrl: `${LINK}?a=1&b=2` };
    const free = eventBookingEmail({ ...mail, amount: 0, transactionId: '', status: 'confirmed' });
    expect(free.html).toContain(`href="${LINK}?a=1&amp;b=2"`);
    expect(free.text).toContain('Amount: Free');
    expect(free.html + free.text).not.toMatch(/Transaction ID|payment is verified/);
    for (const status of ['pending', 'cancelled'] as const) {
      const m = eventBookingEmail({ ...mail, amount: 100, transactionId: 'UTR1', status });
      expect(m.html + m.text).not.toContain(LINK);
    }
  });
});

describe('the end of a day in India', () => {
  it.each([
    ['23:59 in India', '2026-10-15T18:29:59.999Z', false],
    ['midnight in India, still the 15th in UTC', '2026-10-15T18:30:00.000Z', true],
  ])('%s', (_name, now, passed) => {
    expect(hasPassed('2026-10-15T00:00:00.000Z', new Date(now))).toBe(passed);
    expect(hasPassed(new Date('2026-10-15T00:00:00+05:30'), new Date(now))).toBe(passed);
  });

  it('starts at 18:30 UTC of the day before', () => {
    expect(startOfTodayInIndia(new Date('2027-01-01T03:00:00.000Z')).toISOString()).toBe('2026-12-31T18:30:00.000Z');
  });
});

it('hard copies can be sent to all 28 states and 8 union territories', () => {
  expect(new Set(SHIPPING_STATES).size).toBe(36);
  expect(SHIPPING_STATES).toEqual(expect.arrayContaining(['Goa', 'Kerala', 'Telangana', 'Ladakh', 'Puducherry']));
  expect([...SHIPPING_STATES].sort()).toEqual([...SHIPPING_STATES]);
});

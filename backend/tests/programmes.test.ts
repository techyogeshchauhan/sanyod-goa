import type { Express } from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Event } from '../src/models/Event';
import { EventBooking } from '../src/models/EventBooking';
import { getSettings } from '../src/models/Settings';
import { SHIPPING_STATES } from '../src/shared/constants';
import { hasPassed, startOfTodayInIndia } from '../src/shared/utils/dates';
import { csrfAgent, setupTestApp, teardownTestApp } from './helpers';

let app: Express;
let customer: Awaited<ReturnType<typeof csrfAgent>>;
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
  customer = await csrfAgent(app);
  await customer.post('/api/auth/register', { name: 'Yogi', email: 'yogi@example.com', password: 'secret123' }).expect(200);
  await customer.post('/api/auth/login', { email: 'yogi@example.com', password: 'secret123' }).expect(200);
});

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

import net from 'node:net';
import type { AddressInfo } from 'node:net';
import type { Express } from 'express';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { env } from '../src/config/env';
import { Payment } from '../src/models/Payment';
import { getSettings } from '../src/models/Settings';
import { User } from '../src/models/User';
import { seedBooks } from '../src/scripts/seed';
import { csrfAgent, seedUpcomingEvents, setupTestApp, teardownTestApp } from './helpers';

// Rate limits are off in tests; this file switches them on.
vi.mock('../src/config/env', async (original) => ({ ...(await original<typeof import('../src/config/env')>()), isTest: false }));

/** Checkout must not depend on the mail server's speed or on other people behind the same IP address. */
let app: Express;
const sockets = new Set<net.Socket>();
/** Accepts connections and never says anything, like an overloaded or firewalled mail server. */
const silentSmtp = net.createServer((s) => {
  sockets.add(s);
  s.on('error', () => undefined);
});

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

beforeAll(async () => {
  await new Promise<void>((resolve) => silentSmtp.listen(0, '127.0.0.1', resolve));
  Object.assign(env, { DISABLE_RATE_LIMITS: false, SMTP_HOST: '127.0.0.1', SMTP_PORT: (silentSmtp.address() as AddressInfo).port });
  app = await setupTestApp();
  await seedBooks();
  await seedUpcomingEvents();
  const settings = await getSettings();
  Object.assign(settings, { upiIdDefault: 'test@upi', upiIdPdf: 'test@upi', upiIdHardcopy: 'test@upi', adminNotifyEmail: 'admin@example.com' });
  await settings.save();
});

afterAll(async () => {
  for (const s of sockets) s.destroy();
  silentSmtp.close();
  await teardownTestApp();
});

async function customer(email: string) {
  const c = await csrfAgent(app);
  await c.post('/api/auth/register', { name: 'Reader One', email, password: 'secret123' }).expect(200);
  await User.updateOne({ email }, { $set: { emailConfirmed: true } }); // the link would come from the silent mail server
  await c.post('/api/auth/login', { email, password: 'secret123' }).expect(200);
  return c;
}

function pay(c: Awaited<ReturnType<typeof csrfAgent>>, upiTransactionId: string) {
  return c.agent
    .post('/api/payments')
    .set('x-csrf-token', c.token)
    .field({ itemType: 'book_pdf', itemSlug: 'patience-in-life', upiTransactionId })
    .attach('screenshot', PNG, { filename: 'paid.png', contentType: 'image/png' });
}

it('answers a purchase and a booking promptly while the mail server hangs', async () => {
  const c = await customer('slow.mail@example.com');
  const start = Date.now();
  const res = await pay(c, 'SLOWMAIL0001').timeout(10_000);
  expect(res.status).toBe(201);
  expect(res.body.data.emailSent).toBe(false); // not confirmed in time; it is still being tried
  expect(await Payment.countDocuments({ upiTransactionId: 'SLOWMAIL0001' })).toBe(1);
  await c
    .post('/api/event-bookings', { eventSlug: 'stress-management-workshop', name: 'Yogi', email: 'yogi@example.com', phone: '9876543210', upiTransactionId: 'SLOWMAIL0002' })
    .timeout(10_000)
    .expect(201);
  expect(Date.now() - start).toBeLessThan(8_000);
  expect(sockets.size).toBeGreaterThan(0); // the mail server really was contacted
});

it('limits payment submissions per customer, not per IP address', async () => {
  const visitor = await csrfAgent(app);
  const signUps: number[] = [];
  for (let i = 0; i < 12; i++) signUps.push((await visitor.post('/api/newsletter', { email: `reader${i}@example.com` })).status);
  expect(signUps).toContain(429); // the public forms are still limited per IP

  const buyer = await customer('shared.wifi@example.com');
  expect((await pay(buyer, 'SHAREDIP0001').timeout(10_000)).status).toBe(201);

  // One customer can't submit without end, and doesn't use up anyone else's allowance.
  let last = 0;
  for (let i = 0; i < 25 && last !== 429; i++) last = (await pay(buyer, 'SHAREDIP0001')).status;
  expect(last).toBe(429);
  const neighbour = await customer('same.wifi@example.com');
  expect((await pay(neighbour, 'SHAREDIP0002').timeout(10_000)).status).toBe(201);
});

it('one address cannot try passwords on many accounts, and correct logins do not count', async () => {
  // The customers above logged in correctly from this same address.
  const c = await csrfAgent(app);
  const attempts = await Promise.all(Array.from({ length: 24 }, (_, i) => c.post('/api/auth/login', { email: `guess${i}@example.com`, password: 'Password1' })));
  const statuses = attempts.map((r) => r.status);
  expect(statuses.filter((s) => s === 401)).toHaveLength(20);
  expect(statuses.filter((s) => s === 429)).toHaveLength(4);
}, 60_000); // 24 real password hashes, one after another

import mongoose from 'mongoose';
import type { Express } from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ADMIN_SESSION_COLLECTION } from '../src/config/session';
import { Admin } from '../src/models/Admin';
import { Payment } from '../src/models/Payment';
import { getSettings } from '../src/models/Settings';
import { seedBooks, seedDoctors } from '../src/scripts/seed';
import { outbox } from '../src/services/email/mailer';
import { hashPassword } from '../src/utils/passwords';
import { csrfAgent, seedUpcomingEvents, setupTestApp, teardownTestApp } from './helpers';

let app: Express;
let customer: Awaited<ReturnType<typeof csrfAgent>>;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const HOUR = 3_600_000;

beforeAll(async () => {
  app = await setupTestApp();
  await seedBooks();
  await seedDoctors();
  await seedUpcomingEvents();
  await Admin.create({ username: 'boss', passwordHash: await hashPassword('admin-pass-1'), role: 'superadmin' });
  const settings = await getSettings();
  Object.assign(settings, { upiIdDefault: 'test@upi', upiIdPdf: 'test@upi', upiIdHardcopy: 'test@upi' });
  await settings.save();
  customer = await csrfAgent(app);
  await customer.post('/api/auth/register', { name: 'Reader One', email: 'reader@example.com', password: 'secret123' }).expect(200);
  await customer.post('/api/auth/login', { email: 'reader@example.com', password: 'secret123' }).expect(200);
});

afterAll(async () => {
  await teardownTestApp();
});

describe('admin sessions', () => {
  it.each([
    ['12 hours after the last use', false, 12],
    ['30 days after the last use with "Remember me"', true, 30 * 24],
  ])('end %s', async (_name, remember, hours) => {
    const sessions = mongoose.connection.collection(ADMIN_SESSION_COLLECTION);
    await sessions.deleteMany({});
    const admin = await csrfAgent(app);
    await admin.post('/api/admin/auth/login', { username: 'boss', password: 'admin-pass-1', remember }).expect(200);
    const [session] = await sessions.find().toArray();
    expect((session?.expires.getTime() - Date.now()) / HOUR).toBeCloseTo(hours, 1);

    await sessions.updateMany({}, { $set: { expires: new Date(Date.now() - 1000) } });
    await admin.agent.get('/api/admin/dashboard').expect(401);
  });
});

describe('uploaded files are checked by their content', () => {
  let n = 0;
  const send = (file: Buffer, contentType: string) =>
    customer.agent
      .post('/api/payments')
      .set('x-csrf-token', customer.token)
      .field({ itemType: 'book_pdf', itemSlug: 'patience-in-life', upiTransactionId: `CONTENT000${++n}` })
      .attach('screenshot', file, { filename: 'paid.png', contentType });

  beforeEach(() => Payment.deleteMany({}));

  it.each([
    ['a web page', Buffer.from('<html><script>alert(1)</script></html>')],
    ['a PDF', Buffer.from('%PDF-1.4 test')],
    ['an empty file', Buffer.alloc(0)],
  ])('refuses %s that claims to be a PNG', async (_name, file) => {
    const res = await send(file, 'image/png');
    expect(res.status).toBe(400);
    expect(res.body.error.fields.screenshot).toMatch(/not a JPG, PNG, GIF or WEBP image/);
    expect(await Payment.countDocuments()).toBe(0);
  });

  it.each([
    ['PNG', PNG, '.png'],
    ['JPG that is called .png', Buffer.from('ffd8ffe000104a464946', 'hex'), '.jpg'], // common on phones
    ['GIF', Buffer.from('GIF89a....'), '.gif'],
    ['WEBP', Buffer.from('RIFF....WEBPVP8 '), '.webp'],
  ])('accepts a %s and saves it under its real type', async (_name, file, extension) => {
    expect((await send(file, 'image/png')).status).toBe(201);
    expect((await Payment.findOne().orFail()).screenshot.endsWith(extension)).toBe(true);
  });
});

describe('confirmation emails', () => {
  it('go to the account of the customer, not to an address typed into a form', async () => {
    outbox.length = 0;
    await customer
      .post('/api/consultations', {
        doctorSlug: 'manoranjan-shau',
        patientName: 'Meera',
        patientEmail: 'stranger@example.com',
        patientPhone: '9876543210',
        patientAge: 34,
        medicalIssue: 'Migraine',
        appointmentDate: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
        preferredTime: 'morning',
        symptoms: 'Headache every morning',
        consentAccepted: true,
      })
      .expect(201);
    await customer
      .post('/api/event-bookings', { eventSlug: 'stress-management-workshop', name: 'Yogi', email: 'stranger@example.com', phone: '9876543210', upiTransactionId: 'STRANGER0001' })
      .expect(201);
    await expect.poll(() => outbox.map((m) => m.to)).toEqual(['reader@example.com', 'reader@example.com']);
  });
});

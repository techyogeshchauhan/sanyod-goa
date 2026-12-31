import type { Express } from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Admin } from '../src/models/Admin';
import { Book } from '../src/models/Book';
import { getSettings } from '../src/models/Settings';
import { User } from '../src/models/User';
import { seedBooks } from '../src/scripts/seed';
import { outbox, type MailMessage } from '../src/services/email/mailer';
import * as emails from '../src/services/email/templates/orders';
import { resetPasswordEmail } from '../src/services/email/templates/resetPassword';
import type { Lang } from '../src/shared/utils/i18n';
import { hashPassword } from '../src/utils/passwords';
import { csrfAgent, setupTestApp, teardownTestApp } from './helpers';

let app: Express;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

beforeAll(async () => {
  app = await setupTestApp();
  await seedBooks();
  await Book.updateOne({ slug: 'patience-in-life' }, { $set: { i18n: { hi: { title: 'जीवन में धैर्य' }, en: { title: 'Patience in Life' } } } });
  await Admin.create({ username: 'boss', passwordHash: await hashPassword('admin-pass-1'), role: 'superadmin' });
  const settings = await getSettings();
  Object.assign(settings, { upiIdDefault: 'test@upi', upiIdPdf: 'test@upi', upiIdHardcopy: 'test@upi' });
  await settings.save();
});
afterAll(() => teardownTestApp());
beforeEach(() => {
  outbox.length = 0;
});

/** The website sends the language of the page with every request. */
async function visitor(lang?: Lang) {
  const c = await csrfAgent(app);
  const as = (url: string) => {
    const r = c.agent.post(url).set('x-csrf-token', c.token);
    return lang ? r.set('Accept-Language', lang) : r;
  };
  return { post: (url: string, body: object = {}) => as(url).send(body), as };
}
const account = (email: string) => ({ name: 'Asha', email, password: 'secret123' });
const mail = async (to: string, subject: RegExp): Promise<MailMessage> => {
  await expect.poll(() => outbox.some((m) => m.to === to && subject.test(m.subject))).toBe(true);
  return outbox.find((m) => m.to === to && subject.test(m.subject))!;
};

describe('emails in the language of the customer', () => {
  it('sends the password link in the language of the page it was asked on', async () => {
    const hindi = await visitor('hi');
    await hindi.post('/api/auth/register', account('hindi@example.com')).expect(200);
    await hindi.post('/api/auth/forgot-password', { email: 'hindi@example.com' }).expect(200);
    const m = await mail('hindi@example.com', /पासवर्ड बदलें/);
    expect(m.text).toMatch(/\/hi\/reset-password#token=/);
    expect(m.html).toContain('<html lang="hi">');

    const english = await visitor('en');
    await english.post('/api/auth/forgot-password', { email: 'hindi@example.com' }).expect(200);
    expect((await mail('hindi@example.com', /^Reset your SANYOD password$/)).text).toMatch(/\/en\/reset-password#token=/);
  });

  it('writes in English when no language, or another one, is asked for', async () => {
    const plain = await visitor();
    await plain.post('/api/auth/register', account('plain@example.com')).expect(200);
    expect((await User.findOne({ email: 'plain@example.com' }).orFail()).lang).toBe('en');
    const french = await csrfAgent(app);
    await french.agent.post('/api/auth/register').set({ 'x-csrf-token': french.token, 'Accept-Language': 'fr' }).send(account('french@example.com')).expect(200);
    expect((await User.findOne({ email: 'french@example.com' }).orFail()).lang).toBe('en');
  });

  it('uses the language of the last purchase or login when an admin answers later', async () => {
    const email = 'buyer@example.com';
    const english = await visitor('en');
    await english.post('/api/auth/register', account(email)).expect(200);
    const hindi = await visitor('hi');
    await hindi.post('/api/auth/login', { email, password: 'secret123' }).expect(200);
    const paid = await hindi
      .as('/api/payments')
      .field({ itemType: 'book_pdf', itemSlug: 'patience-in-life', upiTransactionId: 'HINDI0000001' })
      .attach('screenshot', PNG, { filename: 'paid.png', contentType: 'image/png' })
      .expect(201);
    expect((await mail(email, /^आपका ऑर्डर मिल गया - जीवन में धैर्य$/)).text).toContain(paid.body.data.payment.orderNumber);

    const admin = await visitor('en'); // the admin panel is in English; the customer's email is not
    await admin.post('/api/admin/auth/login', { username: 'boss', password: 'admin-pass-1' }).expect(200);
    const id = paid.body.data.payment.id as string;
    await admin.post(`/api/admin/payments/${id}/reject`, { reason: 'राशि नहीं मिली' }).expect(200);
    expect((await mail(email, /^भुगतान स्वीकृत नहीं हुआ - जीवन में धैर्य$/)).text).toContain('कारण: राशि नहीं मिली');

    await english.post('/api/auth/login', { email, password: 'secret123' }).expect(200);
    await admin.post(`/api/admin/payments/${id}/approve`).expect(200);
    expect((await mail(email, /^Payment Approved - Patience in Life$/)).html).toContain('/en/my-books');
  });
});

/** Every customer email in every state. */
function everyEmail(lang: Lang): MailMessage[] {
  const c = { to: 'a@example.com', name: 'आशा', lang };
  const item = { title: 'गीता', orderNumber: 'ORD1' };
  const talk = { eventTitle: 'सत्संग', dateText: '1', timeText: '2', location: '3', joinUrl: 'https://meet.example.com/x', amount: 100, transactionId: '4' };
  const until = new Date('2027-05-01');
  return [
    ...(['book_pdf', 'book_hardcopy', 'course'] as const).flatMap((kind) => [
      emails.purchaseConfirmationEmail({ ...c, ...item, kind, amount: 100, transactionId: '5', date: until }),
      emails.paymentApprovedEmail({ ...c, ...item, kind, accessUntil: until }),
    ]),
    emails.paymentRejectedEmail({ ...c, ...item, title: '', reason: '6' }),
    ...(['pending', 'processing', 'shipped', 'delivered', 'cancelled'] as const).map((status) => emails.orderStatusEmail({ ...c, ...item, status, courier: '7', trackingNumber: '8' })),
    ...(['morning', 'afternoon', 'evening', 'any'] as const).map((time) => emails.consultationReceivedEmail({ ...c, doctorName: 'राम', date: '9', time })),
    ...(['pending', 'confirmed', 'completed', 'cancelled'] as const).map((status) => emails.consultationStatusEmail({ ...c, doctorName: 'राम', status })),
    ...(['pending', 'confirmed', 'cancelled'] as const).flatMap((status) => [
      emails.eventBookingEmail({ ...c, ...talk, status }),
      emails.eventBookingEmail({ ...c, ...talk, status, transactionId: '' }),
    ]),
    resetPasswordEmail(c.to, c.name, 'https://example.com/x', 60, lang),
  ];
}
const visible = (html: string) => html.replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, ' ').replace(/&\w+;|https?:\S+/g, ' ');

it('has no English sentence in a Hindi email', () => {
  for (const m of everyEmail('hi')) {
    for (const text of [m.subject, m.text.replace(/https?:\S+/g, ' '), visible(m.html)]) {
      const english = (text.match(/[A-Za-z]{2,}/g) ?? []).filter((w) => !/^(SANYOD|PDF|ORD|pm|am)$/.test(w));
      expect(english, m.subject).toEqual([]);
    }
  }
});

it('fills in every email completely, with links in its language', () => {
  for (const lang of ['hi', 'en'] as const) {
    for (const m of everyEmail(lang)) {
      expect(m.subject + m.text + m.html).not.toMatch(/undefined|null|\[object|NaN|=>/);
      for (const [, path] of m.html.matchAll(/href="[^"]*?:\d+(\/[^"]*)"/g)) expect(path).toMatch(new RegExp(`^/${lang}/`));
    }
  }
});

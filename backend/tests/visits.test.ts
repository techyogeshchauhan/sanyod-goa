import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { Admin } from '../src/models/Admin';
import { AuditLog } from '../src/models/AuditLog';
import { getSettings } from '../src/models/Settings';
import { VisitDay } from '../src/models/VisitDay';
import { indiaDay } from '../src/shared/utils/dates';
import { hashPassword } from '../src/utils/passwords';
import { csrfAgent, setupTestApp, teardownTestApp } from './helpers';

/** Visitor counter (D-38): each browser once, no personal data. */
let app: Express;
const PHONE = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36';
const DAY = 86_400_000;
const today = indiaDay();
const yesterday = indiaDay(new Date(Date.now() - DAY));

beforeAll(async () => {
  app = await setupTestApp();
});
beforeEach(async () => {
  await VisitDay.deleteMany({});
});
afterAll(async () => {
  await teardownTestApp();
});

/** A browser: keeps its cookies. */
async function browser(agentName = PHONE) {
  const c = await csrfAgent(app);
  return { ...c, open: () => c.agent.post('/api/visits').set({ 'x-csrf-token': c.token, 'user-agent': agentName }).expect(200) };
}
const saved = () => VisitDay.find().sort({ _id: 1 }).lean();
const total = async () => (await request(app).get('/api/visits').expect(200)).body.data;

it('counts each browser once, however often it opens the site', async () => {
  expect(await total()).toEqual({ total: 0, since: null });
  const [a, b] = [await browser(), await browser()];
  const first = await a.open();
  expect(first.body.data).toEqual({ total: 1, since: today });
  expect(first.headers['set-cookie']?.[0]).toMatch(new RegExp(`^sanyod\\.visit=${today}; Max-Age=\\d+; Path=/api/visits; Expires=.*HttpOnly; SameSite=Lax`));
  const again = await a.open();
  expect([again.body.data.total, again.headers['set-cookie']]).toEqual([1, undefined]);
  expect((await b.open()).body.data.total).toBe(2);
  // The whole record: a date and two numbers.
  expect(await saved()).toEqual([{ _id: today, visitors: 2, newVisitors: 2 }]);
});

it('counts a returning browser for the day, not for the total', async () => {
  await VisitDay.create({ _id: yesterday, visitors: 1, newVisitors: 1 });
  const c = await browser();
  const cookie = `sanyod.visit=${yesterday}; sanyod.csrf=${c.token}`;
  const res = await request(app).post('/api/visits').set({ 'x-csrf-token': c.token, 'user-agent': PHONE, cookie }).expect(200);
  expect(res.body.data).toEqual({ total: 1, since: yesterday });
  expect(await saved()).toMatchObject([{ _id: yesterday }, { _id: today, visitors: 1, newVisitors: 0 }]);
});

it('ignores search engines, previews, scripts and requests from other sites', async () => {
  for (const name of ['Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'WhatsApp/2.23', 'Mozilla/5.0 HeadlessChrome/130.0', 'curl/8.4', '']) {
    expect((await (await browser(name)).open()).body.data.total, name).toBe(0);
  }
  await request(app).post('/api/visits').set('user-agent', PHONE).expect(403); // no CSRF token
  expect(await saved()).toEqual([]);
});

it('adds the figure from before, which only a super admin can set', async () => {
  await (await browser()).open();
  await Admin.create([
    { username: 'boss', passwordHash: await hashPassword('admin-pass-1'), role: 'superadmin' },
    { username: 'helper', passwordHash: await hashPassword('admin-pass-1'), role: 'admin' },
  ]);
  const login = async (username: string) => {
    const c = await csrfAgent(app);
    await c.post('/api/admin/auth/login', { username, password: 'admin-pass-1' }).expect(200);
    return c;
  };
  const [boss, helper] = [await login('boss'), await login('helper')];
  const save = (c: typeof boss, visitorsBefore: string) => c.agent.put('/api/admin/settings').set('x-csrf-token', c.token).send({ workingHours: '[]', visitorsBefore });
  await save(helper, '5000').expect(403);
  expect((await save(boss, '5000').expect(200)).body.data.visitorsBefore).toBe(5000);
  expect(await total()).toEqual({ total: 5001, since: null });
  expect((await AuditLog.findOne({ action: 'settings.update' }).lean())?.details).toMatchObject({ visitorsBefore: { from: 0, to: 5000 } });
  await save(boss, '-3').expect(400);

  // Every admin sees the daily figures, with a 0 for quiet days.
  const { body } = await helper.agent.get('/api/admin/visits?days=7').expect(200);
  expect([body.data.total, body.data.days.length, body.data.days[5], body.data.days[6]]).toEqual([5001, 7, { day: yesterday, visitors: 0, newVisitors: 0 }, { day: today, visitors: 1, newVisitors: 1 }]);
  await request(app).get('/api/admin/visits').expect(401);
  await save(boss, '').expect(200);
  expect((await getSettings()).visitorsBefore).toBe(0);
});

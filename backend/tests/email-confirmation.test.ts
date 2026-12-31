import net, { type AddressInfo } from 'node:net';
import type { Express } from 'express';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { env } from '../src/config/env';
import { User } from '../src/models/User';
import { csrfAgent, setupTestApp, teardownTestApp } from './helpers';

/** New customers prove that the email address is theirs before they can log in (SEC-14). */
let app: Express;
const mails: { to: string; body: string }[] = [];
let refuse = false;

/** A small mail server that keeps what it receives. */
const smtp = net.createServer((socket) => {
  let to = '';
  let data: string | null = null;
  const say = (line: string) => socket.write(`${line}\r\n`);
  say('220 test');
  socket.on('error', () => undefined);
  socket.on('data', (chunk) => {
    if (data !== null) {
      data += chunk.toString();
      if (data.endsWith('\r\n.\r\n')) {
        // Quoted-printable: soft line breaks and =3D style characters.
        const body = data.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
        mails.push({ to, body });
        data = null;
        say('250 kept');
      }
      return;
    }
    for (const line of chunk.toString().split('\r\n').filter(Boolean)) {
      if (/^RCPT TO:/i.test(line)) to = line.match(/<(.+)>/)?.[1] ?? '';
      if (/^DATA/i.test(line)) {
        data = '';
        say('354 go on');
      } else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n');
      else say(refuse && /^MAIL/i.test(line) ? '535 login refused' : '250 ok');
    }
  });
});

beforeAll(async () => {
  await new Promise<void>((resolve) => smtp.listen(0, '127.0.0.1', resolve));
  Object.assign(env, { SMTP_HOST: '127.0.0.1', SMTP_PORT: (smtp.address() as AddressInfo).port, SMTP_SECURITY: 'none', SMTP_USER: undefined, SMTP_PASS: undefined });
  app = await setupTestApp();
});

beforeEach(async () => {
  mails.length = 0;
  refuse = false;
  await User.deleteMany({});
});

afterAll(async () => {
  smtp.close();
  await teardownTestApp();
});

const EMAIL = 'seeker@example.com';
const register = async (password = 'secret123', name = 'Seeker One') => (await csrfAgent(app)).post('/api/auth/register', { name, email: EMAIL, password }).expect(200);
const login = async (password = 'secret123', confirmToken?: string) => (await csrfAgent(app)).post('/api/auth/login', { email: EMAIL, password, confirmToken });
const mail = async (n = 1) => {
  await expect.poll(() => mails.length, { timeout: 5000 }).toBe(n);
  return mails[n - 1]!;
};
const tokenIn = (body: string) => body.match(/\/login#confirm=([\w-]+)&email=seeker%40example\.com/)?.[1] ?? 'no link';
const isConfirmed = async () => (await User.findOne({ email: EMAIL }))?.emailConfirmed;

it('sends a link, and only the link with the right password opens the account', async () => {
  const res = await register();
  expect(res.body.data.message).toMatch(/link/);
  const { to, body } = await mail();
  expect(to).toBe(EMAIL);
  const token = tokenIn(body);

  const early = await login();
  expect([early.status, early.body.error.code]).toEqual([403, 'EMAIL_NOT_CONFIRMED']);
  expect((await login('secret123', 'x'.repeat(43))).status).toBe(403);
  expect((await login('wrong-one', token)).status).toBe(401); // someone else's click on the link opens nothing
  expect(await isConfirmed()).toBe(false);
  expect(mails).toHaveLength(1); // trying again does not send email after email

  expect((await login('secret123', token)).status).toBe(200);
  expect(await isConfirmed()).toBe(true);
  expect((await login()).status).toBe(200); // no link needed any more
  const stored = await User.findOne({ email: EMAIL }).select('+emailTokenHash +emailTokenExpires').lean();
  expect(stored).not.toHaveProperty('emailTokenHash');
});

it('does not put the typed name into the email: a stranger may receive it', async () => {
  await register('secret123', 'WIN MONEY at evil.example');
  expect((await mail()).body).not.toContain('evil.example');
  await (await csrfAgent(app)).post('/api/auth/forgot-password', { email: EMAIL }).expect(200);
  expect((await mail(2)).body).not.toContain('evil.example');
});

it('writes in the language of the page, with a link to the login page in that language', async () => {
  const c = await csrfAgent(app);
  await c.agent.post('/api/auth/register').set({ 'x-csrf-token': c.token, 'Accept-Language': 'hi' }).send({ name: 'Seeker One', email: EMAIL, password: 'secret123' }).expect(200);
  const { body } = await mail();
  // Hindi parts are sent as base64.
  const parts = [...body.matchAll(/base64\r\n\r\n([\w+/=\r\n]+)/g)].map((m) => Buffer.from(m[1]!, 'base64').toString());
  const text = parts.join('\n') || body;
  expect(text).toContain('बस एक आख़िरी क़दम');
  expect(text).toMatch(/\/hi\/login#confirm=[\w-]{43}&/);
  expect(await User.findOne({ email: EMAIL })).toMatchObject({ lang: 'hi', emailConfirmed: false });
});

it('answers a second sign-up the same way; the owner of the address keeps control', async () => {
  const first = await register('attacker-pass');
  await mail();
  // The real owner signs up later: the newest password counts, and the link that was sent still works.
  const second = await register('owner-pass');
  expect(second.body).toEqual(first.body);
  const token = tokenIn(mails[0]!.body);
  expect((await login('attacker-pass', token)).status).toBe(401);
  expect((await login('owner-pass', token)).status).toBe(200);
  // From now on a sign-up with this address changes nothing and sends nothing.
  expect((await register('attacker-pass')).body).toEqual(first.body);
  expect((await login('attacker-pass')).status).toBe(401);
  expect((await login('owner-pass')).status).toBe(200);
  expect(mails).toHaveLength(1);
});

it('sends a new link when the old one is over', async () => {
  await register();
  const old = tokenIn((await mail()).body);
  await User.updateOne({ email: EMAIL }, { $set: { emailTokenExpires: new Date(Date.now() - 1000), emailTokenSentAt: new Date(Date.now() - 86_400_000) } });
  expect((await login('secret123', old)).status).toBe(403);
  const fresh = tokenIn((await mail(2)).body);
  expect(fresh).not.toBe(old);
  expect((await login('secret123', fresh)).status).toBe(200);
});

it('a password reset confirms the address too', async () => {
  await register();
  await mail();
  const c = await csrfAgent(app);
  await c.post('/api/auth/forgot-password', { email: EMAIL }).expect(200);
  const token = (await mail(2)).body.match(/reset-password#token=([\w-]+)/)?.[1];
  await c.post('/api/auth/reset-password', { token, password: 'brand-new-1', confirmPassword: 'brand-new-1' }).expect(200);
  expect(await isConfirmed()).toBe(true);
  expect((await login('brand-new-1')).status).toBe(200);
});

it('says so when the mail server does not work, and tries again at the next login', async () => {
  refuse = true;
  await register();
  await expect.poll(async () => (await User.findOne({ email: EMAIL }).select('+emailTokenHash +emailTokenSentAt').lean())?.emailTokenSentAt, { timeout: 8000 }).toBeUndefined();
  const res = await login();
  expect([res.status, res.body.error.code]).toEqual([503, 'EMAIL_UNAVAILABLE']);
  refuse = false;
  await expect.poll(async () => (await login()).status, { timeout: 12_000, interval: 1500 }).toBe(403);
  await expect.poll(() => mails.length, { timeout: 5000 }).toBeGreaterThan(0);
  expect((await login('secret123', tokenIn(mails.at(-1)!.body))).status).toBe(200);
}, 30_000);

it('leaves accounts from before this check alone', async () => {
  await register();
  await mail();
  await User.updateOne({ email: EMAIL }, { $unset: { emailConfirmed: '' } });
  expect((await login()).status).toBe(200);
  await register('attacker-pass');
  expect((await login('attacker-pass')).status).toBe(401);
});

it('without a mail server accounts work at once, and cannot be taken over by signing up again', async () => {
  const host = env.SMTP_HOST;
  Object.assign(env, { SMTP_HOST: undefined });
  try {
    await register();
    await register('attacker-pass');
    expect((await login('attacker-pass')).status).toBe(401);
    expect((await login()).status).toBe(200);
  } finally {
    Object.assign(env, { SMTP_HOST: host });
  }
  // The mail server is set up later: an account that was already used keeps its password too.
  await register('attacker-pass');
  expect((await login('attacker-pass')).status).toBe(401);
  expect((await login()).status).toBe(403);
});

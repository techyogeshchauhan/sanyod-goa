import mongoose from 'mongoose';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../src/app';
import { connectDb } from '../src/config/db';
import { env } from '../src/config/env';
import { closeSessionStores } from '../src/config/session';
import { Event } from '../src/models/Event';
import { seedEvents } from '../src/scripts/seed';
import { CSRF_HEADER_NAME } from '../src/shared/constants';

const testUri = env.MONGODB_URI_TEST ?? env.MONGODB_URI.replace(/\/([^/?]+)(\?|$)/, '/$1_test$2');

/** Tests drop their database: only a local server, unless MONGODB_URI_TEST names one explicitly. */
const isLocal = /^mongodb:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//i.test(testUri);

/** An empty test database, for tests that don't need the API. */
export async function setupTestDb(): Promise<void> {
  if (!/test/i.test(testUri)) throw new Error('Refusing to run tests against a non-test database');
  if (!isLocal && !env.MONGODB_URI_TEST) {
    throw new Error('Refusing to drop a remote database: set MONGODB_URI_TEST (e.g. mongodb://127.0.0.1:27017/sanyod_replica_test)');
  }
  await connectDb(testUri);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
}

export async function setupTestApp(): Promise<Express> {
  await setupTestDb();
  return createApp({ mongoUri: testUri });
}

export async function teardownTestApp(): Promise<void> {
  await closeSessionStores();
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

/** The seeded programmes, with the dated ones moved into the future (their real dates are fixed and pass). */
export async function seedUpcomingEvents(): Promise<void> {
  await seedEvents();
  await Event.updateMany({ startDate: { $ne: null } }, { $set: { startDate: new Date(Date.now() + 30 * 86_400_000) } });
}

/** A cookie-keeping client that has fetched a CSRF token. */
export async function csrfAgent(app: Express) {
  const agent = request.agent(app);
  const res = await agent.get('/api/auth/csrf').expect(200);
  const token = res.body.data.csrfToken as string;
  return {
    agent,
    token,
    post: (url: string, body?: object) => agent.post(url).set(CSRF_HEADER_NAME, token).send(body ?? {}),
  };
}

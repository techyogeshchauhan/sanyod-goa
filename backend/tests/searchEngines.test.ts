import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { env } from '../src/config/env';
import { Article } from '../src/models/Article';
import { Course } from '../src/models/Course';
import { Event } from '../src/models/Event';
import { Topic } from '../src/models/Topic';
import { setupTestApp, teardownTestApp } from './helpers';

const site = env.APP_URL.replace(/\/$/, '');
const DAY = 86_400_000;
let app: Express;

beforeAll(async () => {
  app = await setupTestApp();
  const [shown, draft] = await Topic.create([
    { section: 'darshan', slug: 'gyan', title: 'Gyan', isPublished: true },
    { section: 'health', slug: 'draft-topic', title: 'Draft', isPublished: false },
  ]);
  await Article.create([
    { slug: 'first', title: 'First', topics: [draft!._id, shown!._id], isPublished: true },
    { slug: 'only-in-draft', title: 'Hidden', topics: [draft!._id], isPublished: true },
    { slug: 'draft-article', title: 'Draft', topics: [shown!._id], isPublished: false },
  ]);
  await Course.create([
    { title: 'A', slug: 'yoga&peace', image: 'a.jpg', price: 10, isPublished: true },
    { title: 'B', slug: 'draft-course', image: 'b.jpg', price: 10, isPublished: false },
  ]);
  const event = { category: 'online', price: 0, isPublished: true } as const;
  await Event.create([
    { ...event, title: 'Soon', slug: 'soon', startDate: new Date(Date.now() + 5 * DAY) },
    { ...event, title: 'Past', slug: 'past', startDate: new Date(Date.now() - 5 * DAY) },
    { ...event, title: 'Draft', slug: 'draft-event', isPublished: false },
  ]);
});
afterAll(teardownTestApp);

const sitemap = async () => (await request(app).get('/sitemap.xml').expect(200)).text;
const addresses = (text: string) => [...text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);

describe('robots.txt', () => {
  it('keeps the admin panel out, lets the pages load their texts and names the sitemap', async () => {
    const res = await request(app).get('/robots.txt').expect(200).expect('Content-Type', /text\/plain/);
    expect(res.text.split('\n')).toEqual(['User-agent: *', 'Disallow: /admin', '', `Sitemap: ${site}/sitemap.xml`, '']);
  });
});

describe('sitemap.xml', () => {
  it('lists what is published, in both languages, and nothing else', async () => {
    const list = addresses(await sitemap());
    for (const page of ['/courses/yoga%26peace', '/programs/soon', '/darshan/gyan', '/darshan/gyan/first']) {
      expect(list).toContain(site + page);
      expect(list).toContain(`${site}/en${page}`);
    }
    expect(list.filter((a) => /draft|past|only-in/.test(a))).toEqual([]);
    expect(new Set(list).size).toBe(list.length);
  });

  it('names the other language of every page', async () => {
    const res = await request(app).get('/sitemap.xml').expect('Content-Type', /application\/xml/);
    const about = res.text.split('<url>').filter((entry) => entry.includes('/about</loc>'));
    expect(about).toHaveLength(2);
    for (const entry of about) {
      expect(entry).toContain(`hreflang="hi" href="${site}/about"`);
      expect(entry).toContain(`hreflang="en" href="${site}/en/about"`);
      expect(entry).toContain(`hreflang="x-default" href="${site}/about"`);
    }
  });

  it('has every public page of the website (frontend/src/router.tsx)', async () => {
    const router = readFileSync(path.resolve(__dirname, '../../frontend/src/router.tsx'), 'utf8');
    const open = [...router.matchAll(/path: '([^':*]+)', element: page\(/g)].map((m) => `/${m[1]}`);
    expect(open.length).toBeGreaterThan(10);
    const fixed = addresses(await sitemap()).filter((a) => !/\/(courses|programs|darshan|health)\/./.test(a));
    expect(fixed.sort()).toEqual(['/', '/en', ...open.flatMap((p) => [p, `/en${p}`])].map((p) => site + p).sort());
  });
});

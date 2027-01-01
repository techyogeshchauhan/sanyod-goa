import { createHash, createHmac } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Express } from 'express';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { siteRouter } from '../src/modules/site/site';
import { SITE_HEADERS } from '../src/shared/siteHeaders';
import { setupTestApp, teardownTestApp } from './helpers';

/** The built website, served by the API with security headers (SEC-15). */
const dir = mkdtempSync(path.join(tmpdir(), 'sanyod-site-'));
mkdirSync(path.join(dir, 'assets'));
writeFileSync(path.join(dir, 'index.html'), '<!doctype html><div id="root"></div>');
writeFileSync(path.join(dir, 'assets', 'index-abc123.js'), 'console.log(1)');
writeFileSync(path.join(dir, 'photo.jpg'), 'x');
writeFileSync(path.join(dir, '.secret'), 'x');

/** Session storage opens in the background; closing it before that is an unhandled error. A request with a session waits for it. */
async function storesOpened(app: Express) {
  const signature = createHmac('sha256', env.SESSION_SECRET).update('none').digest('base64').replace(/=+$/, '');
  const cookie = encodeURIComponent(`s:none.${signature}`);
  await request(app).get('/api/auth/me').set('Cookie', `sanyod.sid=${cookie}`).expect(200);
  await request(app).get('/api/admin/auth/me').set('Cookie', `sanyod.admin.sid=${cookie}`);
}

let api: Express;
beforeAll(async () => {
  api = await setupTestApp();
  await storesOpened(api);
});
afterAll(async () => {
  await teardownTestApp();
});

describe('the website pages', () => {
  const site = express().use(siteRouter(dir));

  it.each(['/', '/courses/emotional-command', '/admin/payments'])('%s is the app, with every security header and no caching', async (url) => {
    const res = await request(site).get(url).expect(200);
    expect(res.text).toContain('id="root"');
    for (const [name, value] of Object.entries(SITE_HEADERS)) expect(res.headers[name.toLowerCase()]).toBe(value);
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('hashed files are cached for a year; missing files are not answered with a page', async () => {
    const js = await request(site).get('/assets/index-abc123.js').expect(200);
    expect(js.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(js.headers['x-content-type-options']).toBe('nosniff');
    await request(site).get('/assets/old-build.js').expect(404);
    await request(site).get('/photo.png').expect(404);
    await request(site).get('/.secret').expect(404);
    await request(site).get('/..%2f..%2fpackage.json').expect(404);
    await request(site).post('/courses').expect(404);
  });
});

describe('the whole app', () => {
  it('serves the site next to the API, whose own answers stay as they are', async () => {
    const app = createApp({ mongoUri: env.MONGODB_URI_TEST ?? env.MONGODB_URI, siteDir: dir });
    await storesOpened(app);
    expect((await request(app).get('/about').expect(200)).headers['x-frame-options']).toBe('DENY');
    expect((await request(app).get('/api/nothing').expect(404)).body.error.code).toBe('NOT_FOUND');
    expect((await request(app).get('/api/health').expect(200)).headers['x-frame-options']).toBe('SAMEORIGIN');
    await request(app).get('/books.php').expect(301);
    await request(app).get('/media/nothing.png').expect(404);
  });

  it('without a built site there are no pages, and HTTPS is asked for on this host only', async () => {
    await request(api).get('/about').expect(404);
    expect((await request(api).get('/api/health')).headers['strict-transport-security']).not.toContain('includeSubDomains');
  });
});

it('the policy allows the one inline script of index.html, and no others', () => {
  const html = readFileSync(path.resolve(__dirname, '../../frontend/index.html'), 'utf8');
  const inline = [...html.matchAll(/\son\w+="([^"]+)"/g)].map((m) => m[1]!);
  const hashes = inline.map((code) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`);
  const scripts = SITE_HEADERS['Content-Security-Policy']!.split('; ').find((d) => d.startsWith('script-src '));
  // Besides the site's own scripts, only the two files of YouTube's player interface.
  expect(scripts).toBe(`script-src 'self' 'unsafe-hashes' ${hashes.join(' ')} https://www.youtube.com/iframe_api https://www.youtube.com/s/player/`);
  expect([...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>/g)]).toHaveLength(0);
});

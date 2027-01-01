import type { Express } from 'express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Admin } from '../src/models/Admin';
import { AuditLog } from '../src/models/AuditLog';
import { ChannelVideo } from '../src/models/ChannelVideo';
import { Course } from '../src/models/Course';
import { CourseVideo } from '../src/models/CourseVideo';
import { seconds } from '../src/services/youtube/client';
import { shortText } from '../src/services/youtube/shortText';
import { cleanTitle, startChannelSync, suggestSubject, syncChannel } from '../src/services/youtube/sync';
import { CSRF_HEADER_NAME } from '../src/shared/constants';
import type { AdminChannelVideo, HomeVideos, VideoDetail, VideoLibrary } from '../src/shared/types/video';
import { hashPassword } from '../src/utils/passwords';
import { fakeYouTube, sampleVideo, type FakeChannel } from './channel';
import { csrfAgent, setupTestApp, teardownTestApp } from './helpers';

// Maharaj Ji's videos: what the website takes over from YouTube, what visitors get, and what admins decide.

let app: Express;
let admin: Awaited<ReturnType<typeof csrfAgent>>;
let channel: FakeChannel;

beforeAll(async () => {
  app = await setupTestApp();
  await Admin.create({ username: 'helper', passwordHash: await hashPassword('helper-pass-1'), role: 'admin' });
  admin = await csrfAgent(app);
  await admin.post('/api/admin/auth/login', { username: 'helper', password: 'helper-pass-1' }).expect(200);
});
afterAll(teardownTestApp);
beforeEach(async () => {
  await Promise.all([ChannelVideo.deleteMany({}), AuditLog.deleteMany({}), CourseVideo.deleteMany({}), Course.deleteMany({})]);
  channel = fakeYouTube();
});
afterEach(() => vi.unstubAllGlobals());

const record = (youtubeId: string) => ChannelVideo.findOne({ youtubeId }).orFail();
const get = async <T>(url: string) => (await request(app).get(url).expect(200)).body.data as T;
const library = () => get<VideoLibrary>('/api/videos');
const change = (id: string, body: object) => admin.agent.patch(`/api/admin/channel-videos/${id}`).set(CSRF_HEADER_NAME, admin.token).send(body);
const KUNDALINI = 'YHZlMImf80M';

describe('reading the channel', () => {
  it('takes over the whole channel with the approved first selection', async () => {
    expect(await syncChannel()).toEqual({ added: 111, lost: 0, total: 111 });
    const count = (filter: object) => ChannelVideo.countDocuments(filter);
    expect(await count({ kind: 'video', status: 'published' })).toBe(42);
    expect(await count({ kind: 'short', status: 'published' })).toBe(56);
    expect(await count({ status: 'hidden' })).toBe(13);
    expect(await count({ status: 'new' })).toBe(0);
    // Pages of 50: one request for the channel, three for the list, three for the details.
    expect(channel.requests).toHaveLength(7);
    expect(channel.requests.some((r) => r.href.includes('test-key'))).toBe(false);

    const v = await record(KUNDALINI);
    expect(v).toMatchObject({ kind: 'video', subject: 'meditation', ringPosition: 1, durationSec: 2845, hd: true, title: 'How is kundalini awakened?' });
    expect(v.sourceTitle).toContain('कुंडलिनी');
    expect((await record('0x3y8sttQtw')).durationSec).toBeNull();
    // Upright and 2:27, but from before YouTube's longer Shorts: a normal video there, without an upright picture.
    expect((await record('HmOJJLlyQhc')).kind).toBe('video');
  });

  it('lets a new video wait for an admin, with a tidy title and a suggested subject', async () => {
    await syncChannel();
    channel.items.unshift(
      sampleVideo('newshort001', '# श्रीमद् भगवत गीता अध्याय 2  श्लोक 1, ', { duration: 'PT59S', short: true }),
      sampleVideo('newvideo001', 'सांख्य दर्शन कक्षा 10'),
      sampleVideo('uprightlong', 'A long upright video', { duration: 'PT9M', short: true }),
    );
    expect(await syncChannel()).toEqual({ added: 3, lost: 0, total: 114 });
    expect(await record('newshort001')).toMatchObject({ kind: 'short', status: 'new', subject: 'gita', title: 'श्रीमद् भगवत गीता अध्याय 2 श्लोक 1', i18n: { hi: { title: 'श्रीमद् भगवत गीता अध्याय 2 श्लोक 1' } } });
    expect(await record('newvideo001')).toMatchObject({ kind: 'video', status: 'new', subject: 'sankhya' });
    expect((await record('uprightlong')).kind).toBe('video');
    const all = await library();
    expect([...all.videos, ...all.shorts].some((v) => /^(new|upright)/.test(v.id))).toBe(false);
    await request(app).get('/api/videos/newvideo001').expect(404);
  });

  it('never adds the lesson of a course, a stream that still runs, or a video that may not be embedded', async () => {
    const course = await Course.create({ title: 'Paid', slug: 'paid', image: 'x.jpg', price: 100 });
    await CourseVideo.create({ course: course._id, title: 'Lesson', youtubeId: 'paidlesson1' });
    const live = sampleVideo('livestream1', 'Live now');
    live.snippet.liveBroadcastContent = 'live';
    const closed = sampleVideo('notembedded', 'Closed');
    closed.status.embeddable = false;
    channel.items = [sampleVideo('paidlesson1', 'Lesson'), live, closed, sampleVideo('goodvideo01', 'Good')];
    expect(await syncChannel()).toMatchObject({ added: 1, total: 1 });
    expect(await ChannelVideo.distinct('youtubeId')).toEqual(['goodvideo01']);
  });

  it('takes a deleted, private or closed video off the site, and puts it back when it returns', async () => {
    await syncChannel();
    const [deleted, closed, unlisted] = [KUNDALINI, 'B2TJ_lFsoyw', '4vVXKgTYd98'];
    const before = structuredClone(channel.items);
    channel.items = channel.items.filter((i) => i.id !== deleted);
    channel.items.find((i) => i.id === closed)!.status.embeddable = false;
    channel.items.find((i) => i.id === unlisted)!.status.privacyStatus = 'unlisted';
    expect(await syncChannel()).toEqual({ added: 0, lost: 3, total: 111 });
    const shown = (await library()).videos.map((v) => v.id);
    expect(shown).toHaveLength(39);
    for (const id of [deleted, closed, unlisted]) {
      expect(shown).not.toContain(id);
      await request(app).get(`/api/videos/${id}`).expect(404);
    }
    // What YouTube told about it is not kept, what the admin chose is.
    expect(await record(deleted)).toMatchObject({ isAvailable: false, sourceTitle: '', status: 'published', ringPosition: 1 });

    channel.items = before;
    expect(await syncChannel()).toMatchObject({ lost: 0 });
    expect((await library()).videos).toHaveLength(42);
  });

  it('changes nothing when YouTube fails, sends an empty list or misses half of the channel', async () => {
    await syncChannel();
    const before = await ChannelVideo.find().sort({ _id: 1 }).lean();
    const all = channel.items;
    channel.failure = { status: 403, message: 'The request cannot be completed because you have exceeded your <a href="/quota">quota</a>.' };
    await expect(syncChannel()).rejects.toThrow('YouTube refused the request (403): The request cannot be completed because you have exceeded your quota.');
    channel.failure = null;
    channel.items = [];
    await expect(syncChannel()).rejects.toThrow('listed no videos');
    channel.items = all.slice(0, 40);
    await expect(syncChannel()).rejects.toThrow('suddenly misses 71 of 111');
    vi.stubGlobal('fetch', async () => new Response('<html>'));
    await expect(syncChannel()).rejects.toThrow('could not be reached');
    vi.stubGlobal('fetch', async () => Response.json({ items: 'surprise' }));
    await expect(syncChannel()).rejects.toThrow('does not understand');
    expect(await ChannelVideo.find().sort({ _id: 1 }).lean()).toEqual(before);
  });

  it('keeps what an admin wrote, and follows YouTube in the rest', async () => {
    await syncChannel();
    const v = await record(KUNDALINI);
    await change(String(v._id), { title: 'Mine', i18n: { en: { title: 'Mine' } }, subject: 'life', part: 7, kind: 'video', status: 'hidden' }).expect(200);
    const source = channel.items.find((i) => i.id === KUNDALINI)!;
    source.snippet.title = 'Renamed on YouTube';
    source.contentDetails.duration = 'PT10S';
    await syncChannel();
    expect(await record(KUNDALINI)).toMatchObject({ title: 'Mine', i18n: { en: { title: 'Mine' } }, subject: 'life', part: 7, status: 'hidden', sourceTitle: 'Renamed on YouTube', durationSec: 10 });
  });

  it('shares one check between callers, and does not repeat a recent one after a restart', async () => {
    const [a, b] = await Promise.all([syncChannel(), syncChannel()]);
    expect(a).toBe(b);
    channel.requests = [];
    const stop = startChannelSync();
    await new Promise((r) => setTimeout(r, 300));
    stop();
    expect(channel.requests).toHaveLength(0);
  });

  it('hides everything after 30 days without an answer from YouTube, and forgets its data', async () => {
    await syncChannel();
    await ChannelVideo.updateMany({}, { $set: { checkedAt: new Date(Date.now() - 31 * 86_400_000) } });
    expect(await library()).toEqual({ videos: [], shorts: [] });
    expect(await get<HomeVideos>('/api/videos?home=1')).toEqual({ ring: [], shorts: [] });
    channel.failure = { status: 500, message: 'Backend Error' };
    const stop = startChannelSync();
    await vi.waitFor(async () => expect(await ChannelVideo.countDocuments({ sourceTitle: { $ne: '' } })).toBe(0));
    stop();
    channel.failure = null;
    await syncChannel();
    expect((await library()).videos).toHaveLength(42);
  });

  it('reads lengths and tidies titles', () => {
    expect(['PT6S', 'PT22M24S', 'PT1H18M9S', 'P1DT1S', 'PT0S', 'P0D', undefined].map(seconds)).toEqual([6, 1344, 4689, 86_401, null, null, null]);
    expect(cleanTitle('# वर्ण और जाति मे क्या अंतर है?, # वर्ण')).toBe('वर्ण और जाति मे क्या अंतर है?, वर्ण');
    expect(cleanTitle('###')).toBe('###');
    expect(suggestSubject('गीता अध्याय 1 श्लोक 4', false)).not.toBe('gita');
    expect(suggestSubject('Something else', true)).toBe('');
  });

  it("makes a short text of YouTube's descriptions", () => {
    const of = (id: string) => shortText(channel.items.find((v) => v.id === id)!.snippet.description);
    // Without the title line, bullets, hashtags and "like, share and subscribe".
    expect(of('74hW0_4Mv08')).toMatch(/^इस वीडियो में .*— जन्म एवं बाल्यकाल, राजकुमार वर्धमान का जीवन, .* शिक्षाएँ।$/);
    expect(of('fv_anrJLG4A')).toMatch(/क्या है\? ज्ञान, सृष्टि, तपस्या, संतुलन।$/);
    // The author wrote only a link.
    expect(of('LuzjGWftYYk')).toBe('');
    for (const v of channel.items) {
      const text = shortText(v.snippet.description);
      expect(text.length).toBeLessThanOrEqual(360);
      expect(text).not.toMatch(/http|#|subscribe|•|\n/i);
    }
    expect(shortText(`A talk. ${'word '.repeat(100)}`)).toMatch(/^A talk\. word .* word…$/);
    expect(shortText('Just a few words')).toBe('Just a few words');
  });
});

describe('what visitors get', () => {
  beforeEach(async () => void (await syncChannel()));

  it('the home page has the nine chosen videos in their order, and a row of Shorts', async () => {
    const { ring, shorts } = await get<HomeVideos>('/api/videos?home=1');
    expect(ring.map((v) => v.id)).toEqual(['YHZlMImf80M', 'B2TJ_lFsoyw', '4vVXKgTYd98', 'h1L0CJWMxPA', 'GkoAwYqs4c8', '_UB17rw5Q9c', 'LuzjGWftYYk', '74hW0_4Mv08', 'pLfGsZQwRts']);
    expect(ring.every((v) => v.hd)).toBe(true);
    expect(shorts.map((v) => v.part)).toEqual([1, 2, 3, 4, 5, 6, null, null, null, null, null, null]);
    expect(ring[0]).toEqual({
      id: KUNDALINI, kind: 'video', title: 'How is kundalini awakened?', i18n: { hi: { title: 'कुंडलिनी को जागृत कैसे करें?' }, en: { title: 'How is kundalini awakened?' } },
      subject: 'meditation', part: null, durationSec: 2845, publishedAt: expect.stringMatching(/^2025-12-14/), hd: true,
    });
  });

  it('fills a ring with too few videos with the newest ones', async () => {
    await ChannelVideo.updateMany({ youtubeId: { $ne: KUNDALINI } }, { $set: { ringPosition: null } });
    const { ring } = await get<HomeVideos>('/api/videos?home=1');
    expect(ring).toHaveLength(5);
    expect(ring[0]!.id).toBe(KUNDALINI);
    const rest = ring.slice(1).map((v) => v.publishedAt);
    expect(rest).toEqual([...rest].sort().reverse());
    expect(new Set(ring.map((v) => v.id)).size).toBe(5);
  });

  it('the library lists everything published, the Gita in verse order', async () => {
    const { videos, shorts } = await library();
    expect([videos.length, shorts.length]).toEqual([42, 56]);
    expect(shorts.slice(0, 37).map((v) => v.part)).toEqual([...Array.from({ length: 36 }, (_, i) => i + 1), 38]);
    expect(videos.map((v) => v.publishedAt)).toEqual(videos.map((v) => v.publishedAt).sort().reverse());
    expect(JSON.stringify(videos)).not.toContain('description');
  });

  it('a video comes with what to watch next: the following parts of its series first', async () => {
    const class8 = await get<VideoDetail>('/api/videos/ZawDGVgKBf8');
    expect(class8).toMatchObject({ kind: 'video', subject: 'sankhya', part: 8 });
    expect(class8.next).toHaveLength(8);
    expect(class8.next.slice(0, 3).map((v) => v.part)).toEqual([9, null, 1]);
    expect(class8.next.some((v) => v.id === class8.id)).toBe(false);
    expect((await get<VideoDetail>('/api/videos/74hW0_4Mv08')).description).toContain('महावीर');
    expect((await get<VideoDetail>('/api/videos/hJzn-QfV3hI')).next.every((v) => v.kind === 'short')).toBe(true);
    for (const id of ['d7qZz6sZc18', 'AAAAAAAAAAA']) await request(app).get(`/api/videos/${id}`).expect(404);
    await request(app).get('/api/videos/not-an-id').expect(400);
  });

  it('every published video is in the sitemap, and no hidden one', async () => {
    const xml = (await request(app).get('/sitemap.xml').expect(200)).text;
    expect(xml).toContain(`/en/videos/${KUNDALINI}</loc>`);
    expect(xml).toContain('/videos</loc>');
    expect(xml).not.toContain('d7qZz6sZc18');
  });
});

describe('the admin panel', () => {
  beforeEach(async () => void (await syncChannel()));
  const list = async (query = '') => (await admin.agent.get(`/api/admin/channel-videos?pageSize=200${query}`).expect(200)).body as { data: AdminChannelVideo[]; total: number };

  it('needs a login', async () => {
    await request(app).get('/api/admin/channel-videos').expect(401);
    const visitor = await csrfAgent(app);
    await visitor.post('/api/admin/channel-videos/sync').expect(401);
    await visitor.agent.patch(`/api/admin/channel-videos/${(await record(KUNDALINI))._id}`).set(CSRF_HEADER_NAME, visitor.token).send({ status: 'hidden' }).expect(401);
    expect((await record(KUNDALINI)).status).toBe('published');
  });

  it('finds videos by state, kind, subject and title in both languages', async () => {
    expect((await list()).total).toBe(111);
    expect((await list('&status=hidden')).total).toBe(13);
    expect((await list('&status=published&kind=short&subject=gita')).total).toBe(37);
    expect((await list(`&q=${encodeURIComponent('जागृत')}`)).data.map((v) => v.youtubeId)).toContain(KUNDALINI);
    expect((await list('&q=kundalini')).data[0]!.youtubeId).toBe(KUNDALINI);
    await ChannelVideo.updateOne({ youtubeId: KUNDALINI }, { $set: { isAvailable: false } });
    expect((await list('&status=unavailable')).data.map((v) => v.youtubeId)).toEqual([KUNDALINI]);
    await admin.agent.get('/api/admin/channel-videos?status=other').expect(400);
  });

  it('a new video is published with one change, which is logged', async () => {
    channel.items.unshift(sampleVideo('newvideo001', 'New'));
    expect((await admin.post('/api/admin/channel-videos/sync').expect(200)).body.data).toEqual({ added: 1, lost: 0, total: 112 });
    const [waiting] = (await list('&status=new')).data;
    expect(waiting).toMatchObject({ youtubeId: 'newvideo001', status: 'new' });
    await change(waiting!.id, { status: 'published' }).expect(200);
    expect((await library()).videos[0]!.id).toBe('newvideo001');
    expect((await AuditLog.find().sort({ _id: 1 })).map((l) => l.action)).toEqual(['videos.sync', 'videos.update']);
  });

  it('gives each place in the ring to one long video', async () => {
    const [om, short] = await Promise.all([record('nZ-TIN62-TM'), record('hJzn-QfV3hI')]);
    await change(String(om._id), { ringPosition: 1 }).expect(200);
    expect((await record(KUNDALINI)).ringPosition).toBeNull();
    expect((await get<HomeVideos>('/api/videos?home=1')).ring[0]!.id).toBe('nZ-TIN62-TM');
    expect((await change(String(short._id), { ringPosition: 2 }).expect(400)).body.error.fields).toHaveProperty('ringPosition');
    await change(String(om._id), { ringPosition: 10 }).expect(400);
    await change(String(om._id), { kind: 'short' }).expect(200);
    expect((await record('nZ-TIN62-TM')).ringPosition).toBeNull();
  });

  it('refuses unknown fields and empty titles, and clears a number with null', async () => {
    const id = String((await record('ZawDGVgKBf8'))._id);
    await change(id, { youtubeId: 'AAAAAAAAAAA' }).expect(400);
    await change(id, { status: 'new' }).expect(400);
    await change(id, { title: ' ' }).expect(400);
    await change(id, { part: null }).expect(200);
    expect(await record('ZawDGVgKBf8')).toMatchObject({ part: null, subject: 'sankhya', status: 'published' });
  });

  it('tells when the channel was read, and why it could not be', async () => {
    const state = async () => (await admin.agent.get('/api/admin/channel-videos/state').expect(200)).body.data;
    expect(await state()).toMatchObject({ hasKey: true, lastError: null, unavailable: 0, lastCheckAt: expect.any(String) });
    channel.failure = { status: 400, message: 'API key not valid.' };
    const res = await admin.post('/api/admin/channel-videos/sync').expect(502);
    expect(res.body.error).toMatchObject({ code: 'YOUTUBE_ERROR', message: 'YouTube refused the request (400): API key not valid.' });
    expect((await state()).lastError).toContain('API key not valid');
    const figures = (await admin.agent.get('/api/admin/sections').expect(200)).body.data;
    expect(figures.videos).toEqual({ published: 98, waiting: 0, hidden: 13, daysSinceCheck: 0 });
  });
});

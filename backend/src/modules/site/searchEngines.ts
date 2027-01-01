import { Router } from 'express';
import { env } from '../../config/env';
import { Article } from '../../models/Article';
import { ChannelVideo } from '../../models/ChannelVideo';
import { Course } from '../../models/Course';
import { Topic } from '../../models/Topic';
import { browserCache, cached } from '../../services/cache';
import { LANGS, type Lang } from '../../shared/utils/i18n';
import { asyncHandler } from '../../utils/asyncHandler';
import { bookableEvents } from '../events/bookable';
import { visibleVideos } from '../videos/videos.routes';

/**
 * Pages that are always there and open to everyone. Books and doctors have no pages here: theirs need a login.
 * tests/searchEngines.test.ts compares this list with the website's routes.
 */
const PAGES = [
  '/',
  '/programs',
  '/personality-test',
  '/books',
  '/courses',
  '/health',
  '/darshan',
  '/videos',
  '/spirituality/indian-knowledge',
  '/spirituality/library',
  '/spirituality/community',
  '/spirituality/personal-guidance',
  '/about',
  '/contact',
  '/peace-building',
  '/terms',
  '/privacy',
  '/refunds',
];

const siteUrl = env.APP_URL.replace(/\/$/, '');
/** The plain addresses are Hindi, English is at /en (docs/14 D-39; frontend: i18n/lang.ts). */
const address = (lang: Lang, path: string) => siteUrl + (lang === 'hi' ? path : `/${lang}${path === '/' ? '' : path}`);
const xml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const pathOf = (...parts: string[]) => `/${parts.map(encodeURIComponent).join('/')}`;

/** Addresses of everything that is published at the moment. */
async function publishedPaths(): Promise<string[]> {
  const [courses, programmes, topics, articles, videos] = await Promise.all([
    Course.find({ isPublished: true }, 'slug').sort({ sortOrder: 1, createdAt: -1 }).lean(),
    bookableEvents().select('slug').lean(),
    Topic.find({ isPublished: true }, 'section slug').sort({ section: 1, sortOrder: 1, createdAt: 1 }).lean(),
    Article.find({ isPublished: true }, 'slug topics').sort({ sortOrder: 1, createdAt: 1 }).lean(),
    ChannelVideo.find(visibleVideos(), 'youtubeId').sort({ publishedAt: -1 }).lean(),
  ]);
  const topicById = new Map(topics.map((t) => [String(t._id), t]));
  return [
    ...courses.map((c) => pathOf('courses', c.slug)),
    ...programmes.map((e) => pathOf('programs', e.slug)),
    ...topics.map((t) => pathOf(t.section, t.slug)),
    ...videos.map((v) => pathOf('videos', v.youtubeId)),
    // A teaching has one address under each of its topics; the first is enough here.
    ...articles.flatMap((a) => {
      const topic = a.topics.map((id) => topicById.get(String(id))).find(Boolean);
      return topic ? [pathOf(topic.section, topic.slug, a.slug)] : [];
    }),
  ];
}

/** Each page once per language, and each entry names both languages (the same as components/common/LanguageLinks.tsx). */
function toSitemap(paths: string[]): string {
  const entries = paths.flatMap((path) => {
    const link = (hreflang: string, lang: Lang) => `    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${xml(address(lang, path))}"/>`;
    const links = [...LANGS.map((lang) => link(lang, lang)), link('x-default', 'hi')].join('\n');
    return LANGS.map((lang) => `  <url>\n    <loc>${xml(address(lang, path))}</loc>\n${links}\n  </url>`);
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join('\n')}\n</urlset>\n`;
}

/** What search engines ask for: which pages there are, and which to leave out. */
export const searchEnginesRouter = Router();

// /api stays allowed: search engines open the pages like a browser, which loads the texts from there.
searchEnginesRouter.get('/robots.txt', browserCache(3600), (_req, res) => {
  res.type('text/plain').send(`User-agent: *\nDisallow: /admin\n\nSitemap: ${siteUrl}/sitemap.xml\n`);
});

searchEnginesRouter.get(
  '/sitemap.xml',
  browserCache(3600),
  asyncHandler(async (_req, res) => {
    res.type('application/xml').send(await cached('sitemap', async () => toSitemap([...PAGES, ...(await publishedPaths())])));
  }),
);

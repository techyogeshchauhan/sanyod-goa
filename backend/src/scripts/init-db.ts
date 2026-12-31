/**
 * Creates every collection and syncs its indexes with the Mongoose schemas (docs/09 Part B).
 * Safe to re-run: existing collections and data are kept. It only corrects lesson titles that still contain
 * the HTML codes of the old site's pages (&quot;).
 * Usage: npm run db:init
 */
import mongoose from 'mongoose';
import { connectDb, disconnectDb } from '../config/db';
import { env } from '../config/env';
import { CourseVideo } from '../models';
import type { Translations } from '../shared/utils/i18n';

export async function initDb(): Promise<string[]> {
  const existing = new Set((await mongoose.connection.db!.listCollections().toArray()).map((c) => c.name));
  const created: string[] = [];
  for (const m of Object.values(mongoose.models)) {
    if (!existing.has(m.collection.collectionName)) {
      await m.createCollection();
      created.push(m.collection.collectionName);
    }
    await m.syncIndexes();
  }
  return created;
}

const CODES: Record<string, string> = { '&quot;': '"', '&amp;': '&', '&#39;': "'", '&#039;': "'" };
const CODE = /&(?:quot|amp|#0?39);/g;

/** Lesson titles copied from the old pages kept their HTML codes, which visitors would see. */
export async function decodeTitles(): Promise<number> {
  const decode = (s: string) => s.replace(CODE, (c) => CODES[c] ?? c);
  const videos = await CourseVideo.find({ $or: ['title', 'i18n.hi.title', 'i18n.en.title'].map((f) => ({ [f]: new RegExp(CODE.source) })) });
  for (const v of videos) {
    v.title = decode(v.title);
    const texts = v.i18n as Translations<'title'> | null | undefined;
    if (texts) v.i18n = Object.fromEntries(Object.entries(texts).map(([lang, t]) => [lang, { ...t, ...(t?.title ? { title: decode(t.title) } : {}) }]));
    await v.save();
  }
  return videos.length;
}

async function main() {
  await connectDb(env.MONGODB_URI);
  const created = await initDb();
  const decoded = await decodeTitles();
  // eslint-disable-next-line no-console
  console.log(`Collections ready (${Object.keys(mongoose.models).length}). Created: ${created.join(', ') || 'none'}.${decoded ? ` Corrected ${decoded} lesson titles.` : ''}`);
}

if (require.main === module) {
  main()
    .catch((err: Error) => {
      // eslint-disable-next-line no-console
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => disconnectDb());
}

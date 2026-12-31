/**
 * Adds the missing language to the courses, books, programmes and doctors of the live site, from draft
 * translations in seed-data/translations.json (docs/14 D-39). They are visible at once, so let the owner
 * read that file first. Safe to run again: a text that was changed since the first import, or that exists
 * in both languages, is left as it is.
 * Usage: npm run seed:translations
 */
import type { Model } from 'mongoose';
import { connectDb, disconnectDb } from '../config/db';
import { env } from '../config/env';
import { Book } from '../models/Book';
import { Course } from '../models/Course';
import { Doctor } from '../models/Doctor';
import { Event } from '../models/Event';
import { BOOK_TEXTS, COURSE_TEXTS, DOCTOR_TEXTS, EVENT_PAGE_TEXTS } from '../models/i18n';
import { joinLanguages, LANGS, splitLanguages, type Translations } from '../shared/utils/i18n';
import books from './seed-data/books.json';
import courses from './seed-data/courses.json';
import doctors from './seed-data/doctors.json';
import events from './seed-data/events.json';
import translations from './seed-data/translations.json';

type Texts = Record<string, string | undefined>;
const same = (a = '', b = '') => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim();

/** Fills one collection; returns the slugs of the records it changed. */
async function fill(model: Model<never>, fields: readonly string[], originals: object[], drafts: Record<string, Translations>): Promise<string[]> {
  const changed: string[] = [];
  for (const [slug, draft] of Object.entries(drafts)) {
    const record = await (model as unknown as Model<{ i18n?: Translations }>).findOne({ slug });
    if (!record) continue;
    const original = originals.find((o) => (o as Texts).slug === slug) as Texts | undefined;
    const base = Object.fromEntries(fields.map((f) => [f, (record.get(f) as string | null | undefined) ?? '']));
    const texts = splitLanguages(base, record.i18n);
    const added = new Set<string>();
    for (const l of LANGS) {
      for (const [f, text] of Object.entries(draft[l] ?? {})) {
        if (!text || texts[l][f] || !same(base[f], original?.[f])) continue;
        texts[l][f] = text;
        added.add(f);
      }
    }
    if (!added.size) continue;
    const joined = joinLanguages(texts);
    record.set({ ...Object.fromEntries([...added].map((f) => [f, joined.base[f]])), i18n: joined.i18n });
    await record.save();
    changed.push(slug);
  }
  return changed;
}

export async function seedTranslations(): Promise<string[]> {
  const drafts = translations as unknown as Record<'courses' | 'books' | 'events' | 'doctors', Record<string, Translations>>;
  return [
    ...(await fill(Course as never, COURSE_TEXTS, courses, drafts.courses)),
    ...(await fill(Book as never, BOOK_TEXTS, books, drafts.books)),
    ...(await fill(Event as never, EVENT_PAGE_TEXTS, events, drafts.events)),
    ...(await fill(Doctor as never, DOCTOR_TEXTS, doctors, drafts.doctors)),
  ];
}

if (require.main === module) {
  connectDb(env.MONGODB_URI)
    .then(seedTranslations)
    // eslint-disable-next-line no-console
    .then((changed) => console.log(changed.length ? `Added texts to: ${changed.join(', ')}` : 'Nothing to add.'))
    .catch((err: Error) => {
      // eslint-disable-next-line no-console
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => disconnectDb());
}

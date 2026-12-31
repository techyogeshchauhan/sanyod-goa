import { afterAll, beforeAll, expect, it } from 'vitest';
import { Book } from '../src/models/Book';
import { Course } from '../src/models/Course';
import { Event } from '../src/models/Event';
import { seedBooks, seedCourses, seedDoctors, seedEvents } from '../src/scripts/seed';
import translations from '../src/scripts/seed-data/translations.json';
import { seedTranslations } from '../src/scripts/seed-translations';
import type { Translations } from '../src/shared/utils/i18n';
import { setupTestDb, teardownTestApp } from './helpers';

beforeAll(async () => {
  await setupTestDb();
  await Promise.all([seedCourses(), seedBooks(), seedEvents(), seedDoctors()]);
});
afterAll(() => teardownTestApp());

it('adds the missing language and never touches what the owner has written', async () => {
  await Event.updateOne({ slug: 'online-meditation-course' }, { $set: { title: 'Morning Meditation', price: 12300 } });
  await Book.updateOne({ slug: 'dhairya' }, { $set: { i18n: { hi: { title: 'धैर्य' }, en: { title: 'Patience' } } } });

  const changed = await seedTranslations();
  expect(changed).toHaveLength(Object.values(translations).flatMap(Object.keys).length - 1); // all but the finished book

  const course = await Course.findOne({ slug: 'sankhyakarika' }).orFail();
  const texts = course.i18n as Translations;
  expect(texts.hi?.title).toBe('सांख्यकारिका');
  expect(texts.hi?.description).toMatch(/ऋषि कपिल/);
  expect(texts.en?.description).toMatch(/sage Kapila/);
  expect(course.title).toBe('Sankhyakarika'); // plain fields: English, else Hindi
  expect(course.price).toBe(19900);

  const event = await Event.findOne({ slug: 'online-meditation-course' }).orFail();
  expect(event).toMatchObject({ title: 'Morning Meditation', price: 12300, location: 'Online' });
  expect((event.i18n as Translations).hi).toMatchObject({ location: 'ऑनलाइन', durationText: '30 दिन' });
  expect((event.i18n as Translations).hi?.title).toBeUndefined();
  expect(((await Book.findOne({ slug: 'dhairya' }).orFail()).i18n as Translations).en?.title).toBe('Patience');

  expect(await seedTranslations()).toEqual([]);
});

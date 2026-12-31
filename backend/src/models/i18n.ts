import { Schema } from 'mongoose';
import type { Translated, Translations } from '../shared/utils/i18n';

/** `i18n` field of a translated model: { hi: { title … }, en: { title … } }. Validated by the admin form schemas. */
export const i18nField = { type: Schema.Types.Mixed, default: undefined };

/**
 * Translations to send with a record, limited to the fields that are sent. Pass a map to rename them
 * (`{ title: 'itemTitle' }`). Empty when the record has none.
 */
export function i18nOf(doc: { i18n?: unknown } | null | undefined, fields: readonly string[] | Record<string, string>): Translated {
  const all = doc?.i18n as Translations | null | undefined;
  if (!all) return {};
  const names = Array.isArray(fields) ? fields.map((f: string) => [f, f] as const) : Object.entries(fields as Record<string, string>);
  const i18n: Translations = {};
  for (const l of ['hi', 'en'] as const) {
    const texts = names.flatMap(([from, to]) => (all[l]?.[from] ? [[to, all[l][from]] as const] : []));
    if (texts.length) i18n[l] = Object.fromEntries(texts);
  }
  return Object.keys(i18n).length ? { i18n } : {};
}

export const BOOK_TEXTS = ['title', 'author', 'description', 'category', 'language'] as const;
export const COURSE_TEXTS = ['title', 'description', 'level'] as const;
export const EVENT_TEXTS = ['title', 'description', 'badge', 'dateText', 'timeText', 'durationText', 'location'] as const;
/** With the full description, for the programme's own page. */
export const EVENT_PAGE_TEXTS = [...EVENT_TEXTS, 'details'] as const;
/** Topics and articles; `body` only where the whole text is shown. */
export const TEACHING_TEXTS = ['title', 'summary', 'body'] as const;
export const DOCTOR_TEXTS = ['name', 'qualification', 'bio', 'availabilityText'] as const;

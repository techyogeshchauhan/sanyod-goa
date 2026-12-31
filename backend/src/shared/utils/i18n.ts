/** Languages of the public site. The admin panel is in English only. */
export const LANGS = ['hi', 'en'] as const;
export type Lang = (typeof LANGS)[number];

/**
 * Texts of one record in both languages, stored next to the record's own fields:
 * `{ title: 'Yoga', i18n: { hi: { title: 'योग' }, en: { title: 'Yoga' } } }`.
 * The plain fields always hold a text (English, else Hindi). Search, orders, emails and the admin lists use them.
 */
export type Translations<F extends string = string> = Partial<Record<Lang, Partial<Record<F, string>>>>;
export interface Translated {
  i18n?: Translations;
}

/** Plain objects only: files and dates pass through unchanged. */
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && Object.getPrototypeOf(v) === Object.prototype;

/**
 * Puts the texts of one language into every translated record of an API answer. A text missing in
 * that language is shown in the other one.
 */
export function localize<T>(data: T, lang: Lang): T {
  if (Array.isArray(data)) return data.map((v) => localize(v as unknown, lang)) as T;
  if (!isRecord(data)) return data;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) if (k !== 'i18n') out[k] = localize(v, lang);
  if (isRecord(data.i18n)) {
    const other = LANGS.find((l) => l !== lang) as Lang;
    for (const l of [other, lang]) {
      const texts = data.i18n[l];
      if (isRecord(texts)) for (const [k, v] of Object.entries(texts)) if (v) out[k] = v;
    }
  }
  return out as T;
}

const DEVANAGARI = /[\u0900-\u097F]/;
export const languageOf = (text: string): Lang => (DEVANAGARI.test(text) ? 'hi' : 'en');

export type LangTexts<F extends string> = Record<Lang, Record<F, string>>;

/** Texts for the two tabs of an admin form. A record without translations is filed by its script. */
export function splitLanguages<F extends string>(base: Record<F, string>, saved?: Translations<F> | null): LangTexts<F> {
  const out = { hi: {}, en: {} } as LangTexts<F>;
  for (const f of Object.keys(base) as F[]) {
    const known = saved?.hi?.[f] || saved?.en?.[f];
    for (const l of LANGS) out[l][f] = saved?.[l]?.[f] ?? (!known && languageOf(base[f]) === l ? base[f] : '');
  }
  return out;
}

/** The reverse: the plain fields (English, else Hindi) and the translations to store. */
export function joinLanguages<F extends string>(texts: LangTexts<F>): { base: Record<F, string>; i18n: Translations<F> } {
  const base = {} as Record<F, string>;
  const i18n: Translations<F> = {};
  for (const l of LANGS) {
    for (const f of Object.keys(texts[l]) as F[]) {
      const v = texts[l][f].trim();
      base[f] = l === 'en' ? v || (base[f] ?? '') : v; // LANGS lists Hindi first, so English wins
      if (v) (i18n[l] ??= {} as Partial<Record<F, string>>)[f] = v;
    }
  }
  return { base, i18n };
}

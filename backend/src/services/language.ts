import type { Request } from 'express';
import { User } from '../models/User';
import { localize, type Lang } from '../shared/utils/i18n';
import { logger } from '../utils/logger';

/** Language the customer uses the site in. The website sends it with every request (Accept-Language). */
export const langOf = (req: Request): Lang => (req.acceptsLanguages('en', 'hi') || 'en') as Lang;

/** Keeps the language for emails that are sent later, when an admin reviews a payment or booking. */
export function rememberLang(userId: string, lang: Lang): void {
  User.updateOne({ _id: userId, lang: { $ne: lang } }, { $set: { lang } }).catch((err) => logger.warn({ err }, 'Language was not saved'));
}

/** One text of a translated record in a language, or in the other one if it is missing there. */
export function textIn<F extends string>(record: ({ [K in F]?: string | null } & { i18n?: unknown }) | null | undefined, field: F, lang: Lang): string {
  if (!record) return '';
  return (localize({ [field]: record[field], i18n: record.i18n }, lang) as Record<string, string | null | undefined>)[field] ?? '';
}

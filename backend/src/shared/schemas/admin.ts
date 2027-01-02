import { z } from './zod';
import {
  ADMIN_ROLES,
  ARTICLE_KINDS,
  BOOKING_STATUSES,
  CHANNEL_VIDEO_KINDS,
  CONSULTATION_STATUSES,
  COURSE_TYPES,
  DOCTOR_CATEGORIES,
  ENTITLEMENT_TYPES,
  EVENT_CATEGORIES,
  EXPORT_KINDS,
  ITEM_TYPES,
  KPI_RANGES,
  LESSON_KINDS,
  MESSAGE_STATUSES,
  NATURES,
  ORDER_STATUSES,
  PASSWORD_MIN_LENGTH,
  PAYMENT_STATUSES,
  RING_SIZE,
  TOPIC_ICONS,
  TOPIC_KINDS,
  TOPIC_SECTIONS,
  VIDEO_SUBJECTS,
} from '../constants';
import type { Translations } from '../utils/i18n';
import { UPI_ID_PATTERN } from '../utils/upi';

// Admin forms. Book/course/doctor/event forms are multipart (files), so every value
// arrives as a string: numbers and booleans are coerced here.

const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));
const optionalWebUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((v) => v || undefined)
  .refine((v) => v === undefined || /^https?:\/\//i.test(v), 'Enter a valid http or https URL');
/** For z.preprocess: a value sent as a JSON string by a multipart form. Empty means "not sent". */
const fromJson = (message: string) => (v: unknown, ctx: z.RefinementCtx) => {
  if (typeof v !== 'string') return v;
  if (!v) return undefined;
  try {
    return JSON.parse(v) as unknown;
  } catch {
    ctx.addIssue({ code: 'custom', message });
    return z.NEVER;
  }
};
const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
/** Results of the personality test, as a JSON list. A form without the field leaves the saved ones. */
const natureList = z.preprocess(fromJson('Invalid list'), z.array(z.enum(NATURES)).max(NATURES.length).transform((v) => [...new Set(v)]).optional());
const idList = (max: number) => z.preprocess(fromJson('Invalid list'), z.array(objectId).max(max).optional());

/**
 * Texts in Hindi and English: { hi: { title … }, en: { title … } }, sent as one JSON string by multipart
 * forms (they allow only so many fields). `fields` lists the allowed names with their maximum length.
 */
function translations<F extends string>(fields: Record<F, number>) {
  const lang = z.strictObject(Object.fromEntries(Object.entries<number>(fields).map(([f, max]) => [f, text(max).optional()])));
  return z.preprocess(fromJson('Invalid translations'), z.strictObject({ hi: lang.optional(), en: lang.optional() }).optional()) as z.ZodType<Translations<F> | undefined>;
}

/** Empty clears it; undefined means "not in this form". */
const upiId = z
  .string()
  .trim()
  .max(320)
  .optional()
  .refine((v) => !v || UPI_ID_PATTERN.test(v), 'Enter a valid UPI ID, e.g. name@bank');
const slug = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and dashes (e.g. patience-in-life)')
  .max(120);
const optionalSlug = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || undefined)
  .pipe(slug.optional());
const bool = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0', 'on', ''])])
  .optional()
  .transform((v) => (v === undefined || v === '' ? undefined : v === true || v === 'true' || v === '1' || v === 'on'));
/** Rupees in the form (e.g. "499" or "499.50") → paise. Empty → null. */
const rupees = z
  .union([z.number(), z.string()])
  .optional()
  .transform((v, ctx) => {
    if (v === undefined || v === '') return null;
    const n = typeof v === 'number' ? v : Number(String(v).replace(/[₹,\s]/g, ''));
    if (!Number.isFinite(n) || n < 0) {
      ctx.addIssue({ code: 'custom', message: 'Enter a valid amount' });
      return z.NEVER;
    }
    return Math.round(n * 100);
  });
const requiredRupees = rupees.refine((v) => v !== null, 'Price is required');
export const optionalInt = (min: number, max: number) =>
  z
    .union([z.number(), z.string()])
    .optional()
    .transform((v, ctx) => {
      if (v === undefined || v === '') return null;
      const n = Number(v);
      if (!Number.isInteger(n) || n < min || n > max) {
        ctx.addIssue({ code: 'custom', message: `Enter a whole number between ${min} and ${max}` });
        return z.NEVER;
      }
      return n;
    });
const optionalNumber = (min: number, max: number) =>
  z
    .union([z.number(), z.string()])
    .optional()
    .transform((v, ctx) => {
      if (v === undefined || v === '') return null;
      const n = Number(v);
      if (!Number.isFinite(n) || n < min || n > max) {
        ctx.addIssue({ code: 'custom', message: `Enter a number between ${min} and ${max}` });
        return z.NEVER;
      }
      return n;
    });

export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  q: optionalText(100),
  status: optionalText(30),
  itemType: z.enum(ITEM_TYPES).optional(),
  category: optionalText(30),
  eventId: objectId.optional(),
  topicId: objectId.optional(),
});

export const idParamSchema = z.object({ id: objectId });

/** A day in India, "2026-12-31". */
const day = z
  .string()
  .regex(/^\d{4}-\d\d-\d\d$/, 'Choose a date')
  .refine((v) => new Date(`${v}T00:00:00Z`).toJSON()?.slice(0, 10) === v, 'Choose a date that exists');
const optionalDay = day.or(z.literal('')).optional();

export const kpiQuerySchema = z.object({ range: z.enum(KPI_RANGES).default('30d') });
export const searchQuerySchema = z.object({ q: text(100).min(2) });

export const exportParamSchema = z.object({ kind: z.enum(EXPORT_KINDS) });
/** The list's own filters, and the days (both included) in which the records arrived. */
export const exportQuerySchema = listQuerySchema.omit({ page: true, pageSize: true }).extend({ from: day.optional(), to: day.optional() });

export const accessQuerySchema = listQuerySchema.extend({
  status: z.enum(['active', 'ending', 'ended']).or(z.literal('')).optional(),
  itemType: z.enum(ENTITLEMENT_TYPES).optional(),
});
/** The last day of access; null = no end date. */
export const updateAccessSchema = z.object({ lastDay: day.nullable() });

export const announcementSchema = z
  .object({
    enabled: z.boolean(),
    text: text(200),
    linkText: text(40),
    linkUrl: text(500).refine((v) => !v || /^(https?:\/\/[^\s/]|\/(?![/\\]))/i.test(v), 'Enter a page of this site such as /programs, or a full web address'),
    i18n: translations({ text: 200, linkText: 40 }),
    startDay: optionalDay,
    endDay: optionalDay,
  })
  .superRefine((v, ctx) => {
    if (v.enabled && !v.text) ctx.addIssue({ code: 'custom', path: ['text'], message: 'Write the message first' });
    if (v.linkUrl && !v.linkText) ctx.addIssue({ code: 'custom', path: ['linkText'], message: 'Write the text of the link' });
    if (v.linkText && !v.linkUrl) ctx.addIssue({ code: 'custom', path: ['linkUrl'], message: 'Say which page the link opens' });
    if (v.startDay && v.endDay && v.endDay < v.startDay) ctx.addIssue({ code: 'custom', path: ['endDay'], message: 'The last day is before the first day' });
  });

export const rejectPaymentSchema = z.object({ reason: optionalText(500) });
export const paymentStatusFilter = z.enum(PAYMENT_STATUSES);

// Text a form can empty: '' is kept (it clears the value), undefined means "unchanged".
const clearableText = (max: number) => z.string().trim().max(max).optional();

export const updateOrderSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  courier: clearableText(100),
  trackingNumber: clearableText(100),
  notify: z.boolean().optional(),
});

export const bookFormSchema = z.object({
  title: text(200).min(1, 'Title is required'),
  slug: optionalSlug,
  author: z.string().trim().max(120).optional().default(''),
  i18n: translations({ title: 200, author: 120, description: 20000, category: 100, language: 80 }),
  description: z.string().max(20000).optional().default(''),
  category: optionalText(100),
  language: optionalText(80),
  isFeatured: bool,
  pricePdf: rupees,
  priceHardcopy: rupees,
  hardcopyAvailable: bool,
  pages: optionalInt(1, 10000),
  publishedYear: optionalInt(1900, 2100),
  rating: optionalNumber(0, 5),
  reviewCount: optionalInt(0, 10000000),
  awards: z.preprocess(
    fromJson('Invalid awards'),
    z.array(z.object({ name: text(200).min(1, 'Enter the name of the award'), year: optionalInt(1900, 2100), i18n: translations({ name: 200 }) })).max(20).optional(),
  ),
  isPublished: bool,
  sortOrder: optionalInt(-10000, 10000),
  legacyId: optionalInt(1, 10000000),
});

export const courseFormSchema = z.object({
  title: text(200).min(1, 'Title is required'),
  slug: optionalSlug,
  description: z.string().max(20000).optional().default(''),
  price: requiredRupees,
  discountPercent: optionalInt(0, 99),
  level: optionalText(60),
  i18n: translations({ title: 200, description: 20000, level: 60 }),
  hasCertificate: bool,
  type: z.enum(COURSE_TYPES).optional(),
  bookIds: idList(20),
  topicIds: idList(50),
  recommendedFor: natureList,
  popularRank: optionalInt(1, 100),
  upiId,
  removeQrImage: bool,
  isPublished: bool,
  sortOrder: optionalInt(-10000, 10000),
  legacyId: optionalInt(1, 10000000),
});

/** Accepts a YouTube ID or any YouTube URL and keeps the ID. */
export const youtubeIdSchema = z
  .string({ error: 'YouTube link or ID is required' })
  .trim()
  .transform((v, ctx) => {
    const match = v.match(/(?:youtu\.be\/|embed\/|shorts\/|[?&]v=)([\w-]{6,20})/) ?? v.match(/^([\w-]{6,20})$/);
    if (!match?.[1]) {
      ctx.addIssue({ code: 'custom', message: 'Enter a YouTube link or video ID' });
      return z.NEVER;
    }
    return match[1];
  });

const optionalYoutube = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || undefined)
  .pipe(youtubeIdSchema.optional());

const TEACHING_TEXTS = { title: 200, summary: 500, body: 60000 };
const teachingFields = {
  title: text(200).min(1, 'Title is required'),
  slug: optionalSlug,
  summary: z.string().trim().max(500).optional().default(''),
  body: z.string().max(60000).optional().default(''),
  i18n: translations(TEACHING_TEXTS),
  removeImage: bool,
  isPublished: bool,
  sortOrder: optionalInt(-10000, 10000),
};

export const topicFormSchema = z.object({
  ...teachingFields,
  section: z.enum(TOPIC_SECTIONS),
  kind: z.enum(TOPIC_KINDS),
  parentId: objectId
    .or(z.literal(''))
    .optional()
    .transform((v) => v || null),
  icon: z.enum(TOPIC_ICONS).or(z.literal('')).optional().default(''),
  lessonIds: idList(50),
});

export const articleFormSchema = z.object({
  ...teachingFields,
  kind: z.enum(ARTICLE_KINDS),
  topicIds: z.preprocess(fromJson('Invalid list'), z.array(objectId, { error: 'Choose at least one topic' }).min(1, 'Choose at least one topic').max(20)),
  /** Needed for a video; ignored for the other kinds. */
  youtube: optionalYoutube,
});

/** Changes to a video of the YouTube channel: only the fields that are sent. null clears a number. */
export const channelVideoSchema = z.strictObject({
  status: z.enum(['published', 'hidden']).optional(),
  kind: z.enum(CHANNEL_VIDEO_KINDS).optional(),
  title: text(200).min(1, 'Title is required').optional(),
  i18n: translations({ title: 200 }),
  subject: z.enum(VIDEO_SUBJECTS).or(z.literal('')).optional(),
  part: z.number({ error: 'Enter a whole number' }).int('Enter a whole number').min(1, 'Enter a number from 1').max(999).nullable().optional(),
  ringPosition: z.number().int().min(1).max(RING_SIZE).nullable().optional(),
});
export const channelVideoListSchema = listQuerySchema.extend({
  status: z.enum(['new', 'published', 'hidden', 'unavailable']).or(z.literal('')).optional(),
  kind: z.enum(CHANNEL_VIDEO_KINDS).or(z.literal('')).optional(),
  subject: z.enum(VIDEO_SUBJECTS).or(z.literal('')).optional(),
});

/** A lesson: JSON, or multipart when it has a PDF. */
export const videoFormSchema = z.object({
  kind: z.enum(LESSON_KINDS).optional().default('video'),
  title: text(300).min(1, 'Title is required'),
  i18n: translations({ title: 300, body: 60000 }),
  /** Needed for a video; ignored for the other kinds. */
  youtube: optionalYoutube,
  body: z.string().max(60000).optional().default(''),
  isFree: bool.transform((v) => v ?? false),
  recommendedFor: natureList,
  /** Empty or null clears the duration. */
  durationMinutes: z.preprocess((v) => v ?? undefined, optionalNumber(0, 1000)),
  isPublished: bool.transform((v) => v ?? true),
  sortOrder: z.coerce.number().int().min(0).max(100000).optional(),
}).superRefine((v, ctx) => {
  if (v.kind === 'video' && !v.youtube) ctx.addIssue({ code: 'custom', path: ['youtube'], message: 'YouTube link or ID is required' });
  if (v.kind === 'text' && !v.body.trim()) ctx.addIssue({ code: 'custom', path: ['body'], message: 'Write the text of the lesson' });
});
export const reorderVideosSchema = z.object({ ids: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).min(1).max(1000) });

export const doctorFormSchema = z.object({
  name: text(120).min(2, 'Name is required').transform((v) => v.replace(/^dr\.?\s+/i, '')),
  slug: optionalSlug,
  /** JSON: [{ category, specialisations }] */
  categories: z
    .string()
    .transform((v, ctx) => {
      try {
        return JSON.parse(v) as unknown;
      } catch {
        ctx.addIssue({ code: 'custom', message: 'Invalid categories' });
        return z.NEVER;
      }
    })
    .pipe(
      z
        .array(z.object({ category: z.enum(DOCTOR_CATEGORIES), specialisations: z.string().trim().max(5000).default(''), i18n: translations({ specialisations: 5000 }) }))
        .min(1, 'Choose at least one category'),
    ),
  topicIds: idList(50),
  qualification: optionalText(120),
  i18n: translations({ name: 120, qualification: 120, bio: 20000, availabilityText: 80 }),
  experienceYears: optionalInt(0, 80),
  fee: requiredRupees,
  bio: z.string().max(20000).optional().default(''),
  rating: optionalNumber(0, 5),
  isVerified: bool,
  availabilityText: optionalText(80),
  isActive: bool,
  sortOrder: optionalInt(-10000, 10000),
  removeCv: bool,
});

export const updateConsultationSchema = z.object({
  status: z.enum(CONSULTATION_STATUSES),
  adminNotes: clearableText(3000),
  notify: z.boolean().optional(),
});

export const eventFormSchema = z.object({
  title: text(200).min(1, 'Title is required'),
  slug: optionalSlug,
  category: z.enum(EVENT_CATEGORIES),
  description: z.string().max(5000).optional().default(''),
  details: z.string().max(60000).optional().default(''),
  topicIds: idList(50),
  /** undefined = not in the form, so an older panel can't clear it by accident. */
  joinUrl: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .refine((v) => !v || /^https:\/\/\S+$/i.test(v), 'Enter a full link that starts with https://'),
  badge: optionalText(40),
  i18n: translations({ title: 200, description: 5000, details: 60000, badge: 40, dateText: 80, timeText: 80, durationText: 80, location: 200 }),
  startDate: z
    .string()
    .optional()
    .transform((v) => (v ? new Date(`${v}T00:00:00.000Z`) : null)),
  dateText: optionalText(80),
  timeText: optionalText(80),
  durationText: optionalText(80),
  location: optionalText(200),
  price: requiredRupees,
  capacity: optionalInt(0, 100000),
  enrolledCount: optionalInt(0, 1000000),
  rating: optionalNumber(0, 5),
  ctaLabel: z.enum(['Book Now', 'Enroll Now']).optional(),
  upiId,
  removeQrImage: bool,
  isPublished: bool,
  sortOrder: optionalInt(-10000, 10000),
});

export const updateBookingSchema = z.object({ status: z.enum(BOOKING_STATUSES), notify: z.boolean().optional() });

export const updateUserSchema = z.object({ isActive: z.boolean() });
/** Whose data to look up or delete. */
export const personalDataSchema = z.object({ email: z.string().trim().toLowerCase().pipe(z.email('Enter an email address')) });

export const grantEntitlementSchema = z.object({
  userId: z.string().regex(/^[a-f0-9]{24}$/i),
  itemType: z.enum(ENTITLEMENT_TYPES),
  itemId: z.string().regex(/^[a-f0-9]{24}$/i),
});

export const messageStatusSchema = z.object({ status: z.enum(MESSAGE_STATUSES) });

export const settingsFormSchema = z.object({
  upiIdDefault: upiId,
  upiIdBooks: upiId,
  contactEmail: z.string().trim().email().or(z.literal('')).optional().transform((v) => v || undefined),
  contactPhone: optionalText(30),
  location: optionalText(200),
  workingHours: z
    .string()
    .transform((v, ctx) => {
      try {
        return JSON.parse(v) as unknown;
      } catch {
        ctx.addIssue({ code: 'custom', message: 'Invalid opening hours' });
        return z.NEVER;
      }
    })
    .pipe(z.array(z.object({ label: text(60).min(1), value: text(120).min(1) })).max(14)),
  facebookUrl: optionalWebUrl,
  twitterUrl: optionalWebUrl,
  instagramUrl: optionalWebUrl,
  linkedinUrl: optionalWebUrl,
  adminNotifyEmail: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined)
    .pipe(z.string().email().optional()),
  visitorsBefore: optionalInt(0, 1_000_000_000),
  /** Clear a QR image (no new file uploaded for it). */
  removeQrImageBooks: bool,
  removeQrImageCourses: bool,
});

export const createAdminSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_.-]{3,40}$/, 'Use 3-40 letters, numbers, dots, dashes or underscores'),
  name: optionalText(100),
  email: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined)
    .pipe(z.string().email().optional()),
  role: z.enum(ADMIN_ROLES).default('admin'),
  password: z.string().min(PASSWORD_MIN_LENGTH + 2, `Minimum ${PASSWORD_MIN_LENGTH + 2} characters`).max(72),
});

export const updateAdminSchema = z.object({
  name: optionalText(100),
  email: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined)
    .pipe(z.string().email().optional()),
  role: z.enum(ADMIN_ROLES).optional(),
  isActive: z.boolean().optional(),
  password: z
    .string()
    .optional()
    .transform((v) => v || undefined)
    .pipe(z.string().min(PASSWORD_MIN_LENGTH + 2).max(72).optional()),
});

export const changeOwnPasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(PASSWORD_MIN_LENGTH + 2, `Minimum ${PASSWORD_MIN_LENGTH + 2} characters`).max(72),
});

export type ListQuery = z.infer<typeof listQuerySchema>;
export type BookFormInput = z.infer<typeof bookFormSchema>;
export type CourseFormInput = z.infer<typeof courseFormSchema>;
export type TopicFormInput = z.infer<typeof topicFormSchema>;
export type ArticleFormInput = z.infer<typeof articleFormSchema>;
export type VideoFormInput = z.input<typeof videoFormSchema>;
export type DoctorFormInput = z.infer<typeof doctorFormSchema>;
export type EventFormInput = z.infer<typeof eventFormSchema>;
export type SettingsFormInput = z.infer<typeof settingsFormSchema>;
export type AccessQuery = z.infer<typeof accessQuerySchema>;
export type ExportQuery = z.infer<typeof exportQuerySchema>;
export type AnnouncementInput = z.infer<typeof announcementSchema>;
export type CreateAdminInput = z.input<typeof createAdminSchema>;
export type UpdateAdminInput = z.input<typeof updateAdminSchema>;

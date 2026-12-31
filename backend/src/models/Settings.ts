import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { cached } from '../services/cache';
import { i18nField } from './i18n';

const workingHourSchema = new Schema(
  { label: { type: String, trim: true }, value: { type: String, trim: true } },
  { _id: false },
);

/**
 * Site settings edited by the admin (one document, key "site"). Operational values are
 * intentionally empty until configured in the admin panel.
 */
const settingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: 'site' },
    /** Courses and programmes that have no UPI ID of their own. */
    upiIdDefault: { type: String, trim: true, default: '' },
    /** True once upiIdDefault was changed in the admin: programmes then stop using the old books picture. */
    defaultUpiSaved: { type: Boolean, default: false },
    /** Books, PDF and hard copy alike. Empty = not saved yet: the two older IDs below still apply. */
    upiIdBooks: { type: String, trim: true, default: '' },
    /** Before upiIdBooks: PDF purchases. Kept equal to upiIdBooks once that is saved. */
    upiIdPdf: { type: String, trim: true, default: '' },
    /** Before upiIdBooks: hard copies. Kept equal to upiIdBooks once that is saved. */
    upiIdHardcopy: { type: String, trim: true, default: '' },
    /** QR picture for the books UPI ID. Public path or /media key. See services/payTo. */
    qrImageBooks: { type: String, default: '' },
    /** QR picture for upiIdDefault. */
    qrImageCourses: { type: String, default: '' },
    contactEmail: { type: String, trim: true, default: '' },
    contactPhone: { type: String, trim: true, default: '' },
    location: { type: String, trim: true, default: '' },
    workingHours: { type: [workingHourSchema], default: [] },
    socialLinks: {
      facebook: { type: String, trim: true, default: '' },
      twitter: { type: String, trim: true, default: '' },
      instagram: { type: String, trim: true, default: '' },
      linkedin: { type: String, trim: true, default: '' },
    },
    /** Visitors counted before this site's own counter, e.g. in the old hosting's statistics. */
    visitorsBefore: { type: Number, default: 0, min: 0 },
    /** Message on top of every page of the website (services/announcement.ts). */
    announcement: {
      enabled: { type: Boolean, default: false },
      text: { type: String, trim: true, default: '' },
      linkText: { type: String, trim: true, default: '' },
      linkUrl: { type: String, trim: true, default: '' },
      i18n: i18nField,
      /** First and last day in India, "2026-12-31"; '' = no limit. */
      startDay: { type: String, default: '' },
      endDay: { type: String, default: '' },
      changedAt: { type: Date },
    },
    /** Admin notifications go to this configured address; blank disables email notifications. */
    adminNotifyEmail: { type: String, trim: true },
  },
  { timestamps: true },
);

export type SettingsAttrs = InferSchemaType<typeof settingsSchema>;
export type SettingsDoc = HydratedDocument<SettingsAttrs>;
export const Settings = model('Settings', settingsSchema);

/** The site settings, created with defaults on first use. */
/**
 * Read-only site settings, cached (see services/cache): payment screens and the footer read them
 * on most page views. Use getSettings() to change and save them.
 */
export function getSettingsCached(): Promise<Readonly<SettingsAttrs>> {
  return cached('settings', async () => (await getSettings()).toObject() as SettingsAttrs);
}

export async function getSettings(): Promise<SettingsDoc> {
  return Settings.findOneAndUpdate({ key: 'site' }, { $setOnInsert: { key: 'site' } }, { upsert: true, returnDocument: 'after' });
}

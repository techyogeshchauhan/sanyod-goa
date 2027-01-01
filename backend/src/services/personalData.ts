import { rm } from 'node:fs/promises';
import type { Types } from 'mongoose';
import { AuditLog } from '../models/AuditLog';
import { Consultation } from '../models/Consultation';
import { Entitlement } from '../models/Entitlement';
import { Event } from '../models/Event';
import { EventBooking } from '../models/EventBooking';
import { ContactMessage, GuidanceRequest, NewsletterSubscriber } from '../models/FormSubmissions';
import { Order } from '../models/Order';
import { Payment } from '../models/Payment';
import { User } from '../models/User';
import { revokeUserSessions } from '../modules/auth/auth.service';
import { DELETED_EMAIL_DOMAIN, KEEP_YEARS } from '../shared/constants';
import type { OldData, PersonalData } from '../shared/types/admin';
import { hasPassed } from '../shared/utils/dates';
import { conflict, notFound } from '../utils/errors';
import { resolveKey } from './storage';

// Deleting what the website knows about a person (privacy policy, D-47). The sales records stay, as the tax
// rules ask, without email address and phone number.

type Filter = Record<string, unknown>;

/** Takes the place of a deleted payment screenshot and phone number: both fields must have a value. */
const NO_FILE = 'deleted';
const NO_PHONE = '0000000000';

/** Any of the conditions. None at all matches nothing: an empty filter would match every record. */
const anyOf = (conditions: Filter[]): Filter => (conditions.length ? { $or: conditions } : { _id: null });
const both = (...conditions: Filter[]): Filter => ({ $and: conditions });

/** The records of one person: those of the account, and those without one that carry the email address. */
function recordsOf(userId: Types.ObjectId | null, email: string) {
  const own: Filter[] = userId ? [{ user: userId }] : [];
  const payments = anyOf(own);
  const bookings = anyOf([...own, { user: null, email }]); // bookings from the old site have no account
  const sold = { $or: [{ amount: { $gt: 0 } }, { order: { $ne: null } }] };
  return {
    sales: both(payments, sold),
    gifts: both(payments, { amount: 0, order: null }), // access given by an admin
    orders: anyOf(own),
    paidBookings: both(bookings, { amount: { $gt: 0 } }),
    freeBookings: both(bookings, { amount: 0 }),
    access: anyOf(own),
    consultations: anyOf([...own, { patientEmail: email }]),
    byEmail: { email },
  };
}

/** What is stored under an email address, and what would happen to it. */
export async function findPersonalData(email: string): Promise<PersonalData> {
  const user = await User.findOne({ email }, 'name createdAt');
  const r = recordsOf(user?._id ?? null, email);
  const [access, screenshots, consultations, contact, guidance, newsletter, freeBookings, payments, orders, paidBookings, openPayments, openOrders, openBookings] =
    await Promise.all([
      Entitlement.countDocuments(r.access),
      Payment.countDocuments(both(r.sales, { screenshot: { $ne: NO_FILE } })),
      Consultation.countDocuments(r.consultations),
      ContactMessage.countDocuments(r.byEmail),
      GuidanceRequest.countDocuments(r.byEmail),
      NewsletterSubscriber.countDocuments(r.byEmail),
      EventBooking.countDocuments(r.freeBookings),
      Payment.countDocuments(r.sales),
      Order.countDocuments(r.orders),
      EventBooking.countDocuments(r.paidBookings),
      Payment.countDocuments(both(r.sales, { status: 'pending' })),
      Order.countDocuments(both(r.orders, { status: { $in: ['processing', 'shipped'] } })),
      EventBooking.countDocuments(both(r.paidBookings, { status: 'pending' })),
    ]);
  return {
    email,
    account: user && { id: String(user._id), name: user.name, createdAt: (user as unknown as { createdAt: Date }).createdAt.toISOString() },
    removes: { access, screenshots, consultations, messages: contact + guidance, newsletter, freeBookings },
    keeps: { payments, orders, bookings: paidBookings },
    open: { payments: openPayments, orders: openOrders, bookings: openBookings },
  };
}

const sum = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + b, 0);

/** Throws if the file is still there afterwards, so that nothing is reported as deleted that is not. */
async function removePrivateFile(key: string) {
  let path: string;
  try {
    path = resolveKey('private', key);
  } catch {
    return; // not a file of ours
  }
  await rm(path, { force: true });
}

/**
 * Deletes a person's data for good. Can be repeated after a failure: the account, which leads to everything
 * else, goes last.
 */
export async function deletePersonalData(email: string): Promise<PersonalData> {
  const user = await User.findOne({ email }, 'isActive');
  // First nobody can log in any more: nothing new arrives while the rest is deleted.
  if (user) {
    await User.updateOne({ _id: user._id }, { $set: { isActive: false } });
    await revokeUserSessions(String(user._id));
  }
  const data = await findPersonalData(email);
  if (sum(data.open)) {
    if (user) await User.updateOne({ _id: user._id }, { $set: { isActive: user.isActive } });
    throw conflict('DATA_IN_USE', 'Finish the open payments, orders and bookings of this person first.');
  }
  if (!user && !sum(data.removes) && !sum(data.keeps)) throw notFound('Nothing is stored under this email address.');

  const r = recordsOf(user?._id ?? null, email);
  for (const p of await Payment.find(both(r.sales, { screenshot: { $ne: NO_FILE } }), 'screenshot')) {
    await removePrivateFile(p.screenshot);
    await Payment.updateOne({ _id: p._id }, { $set: { screenshot: NO_FILE } });
  }
  for (const b of await EventBooking.find(both(r.freeBookings, { status: 'confirmed' }), 'event')) {
    const event = await Event.findById(b.event, 'startDate');
    await b.deleteOne();
    // The seat of a coming programme is free again. Past ones keep their number of guests.
    if (event && !hasPassed(event.startDate)) await Event.updateOne({ _id: event._id, enrolledCount: { $gt: 0 } }, { $inc: { enrolledCount: -1 } });
  }
  await Promise.all([
    EventBooking.deleteMany(r.freeBookings),
    EventBooking.updateMany(r.paidBookings, { $set: { email: `deleted@${DELETED_EMAIL_DOMAIN}`, phone: NO_PHONE } }),
    Payment.updateMany(both(r.sales, { shippingAddress: { $ne: null } }), { $set: { 'shippingAddress.phone': NO_PHONE } }),
    Order.updateMany(r.orders, { $set: { 'shippingAddress.phone': NO_PHONE } }),
    Entitlement.deleteMany(r.access),
    Payment.deleteMany(r.gifts),
    Consultation.deleteMany(r.consultations),
    ContactMessage.deleteMany(r.byEmail),
    GuidanceRequest.deleteMany(r.byEmail),
    NewsletterSubscriber.deleteMany(r.byEmail),
    AuditLog.updateMany({ entity: 'User', 'details.email': email }, { $set: { 'details.email': '(deleted)' } }),
  ]);
  if (user && sum(data.keeps)) {
    // The name belongs to the sales records. The address is free for a new account.
    await User.updateOne(
      { _id: user._id },
      {
        $set: { email: `deleted-${String(user._id)}@${DELETED_EMAIL_DOMAIN}`, deletedAt: new Date() },
        $unset: {
          passwordHash: '', legacyPasswordHash: '', legacyAlgo: '', passwordResetTokenHash: '', passwordResetExpires: '',
          emailConfirmed: '', emailTokenHash: '', emailTokenExpires: '', emailTokenSentAt: '', lastLoginAt: '', lang: '',
        },
      },
    );
  } else if (user) await user.deleteOne();
  return data;
}

// ---- Old records -------------------------------------------------------------------------

function yearsAgo(years: number, now: Date): Date {
  const day = new Date(now);
  day.setUTCFullYear(day.getUTCFullYear() - years);
  return day;
}

/** Records that are older than the privacy policy allows, and newsletter addresses that were switched off. */
const expired = (now: Date) => ({
  consultations: { createdAt: { $lt: yearsAgo(KEEP_YEARS.consultations, now) } },
  messages: { createdAt: { $lt: yearsAgo(KEEP_YEARS.messages, now) } },
  newsletter: { isActive: false },
});

export async function countOldData(now = new Date()): Promise<OldData> {
  const old = expired(now);
  const [consultations, contact, guidance, newsletter] = await Promise.all([
    Consultation.countDocuments(old.consultations),
    ContactMessage.countDocuments(old.messages),
    GuidanceRequest.countDocuments(old.messages),
    NewsletterSubscriber.countDocuments(old.newsletter),
  ]);
  return { consultations, messages: contact + guidance, newsletter };
}

export async function deleteOldData(now = new Date()): Promise<OldData> {
  const old = expired(now);
  const [consultations, contact, guidance, newsletter] = await Promise.all([
    Consultation.deleteMany(old.consultations),
    ContactMessage.deleteMany(old.messages),
    GuidanceRequest.deleteMany(old.messages),
    NewsletterSubscriber.deleteMany(old.newsletter),
  ]);
  return { consultations: consultations.deletedCount, messages: contact.deletedCount + guidance.deletedCount, newsletter: newsletter.deletedCount };
}

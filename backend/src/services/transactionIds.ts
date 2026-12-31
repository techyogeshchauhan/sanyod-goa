import type { Types } from 'mongoose';
import { EventBooking } from '../models/EventBooking';
import { Payment } from '../models/Payment';
import { conflict } from '../utils/errors';

/** "utr123" and "UTR123" are the same transaction. */
const ANY_CASE = { locale: 'en', strength: 2 };

const STATUSES = {
  /** Waiting for review or accepted (a rejected purchase or cancelled booking frees its ID). */
  active: { payment: ['pending', 'approved'], booking: ['pending', 'confirmed'] },
  accepted: { payment: ['approved'], booking: ['confirmed'] },
} as const;

/**
 * The other purchase or programme booking that uses this UPI transaction ID, described for the
 * admin, or null. The unique indexes only cover one item type (Payment) or bookings (EventBooking),
 * and are case-sensitive; one transfer may pay for only one thing across all of them.
 */
export async function transactionUsedBy(transactionId: string, self: Types.ObjectId, scope: keyof typeof STATUSES): Promise<string | null> {
  const other = { upiTransactionId: transactionId, _id: { $ne: self } };
  const [payment, booking] = await Promise.all([
    Payment.findOne({ ...other, status: { $in: STATUSES[scope].payment } }, 'orderNumber').collation(ANY_CASE).lean(),
    EventBooking.findOne({ ...other, status: { $in: STATUSES[scope].booking } }, 'name').collation(ANY_CASE).lean(),
  ]);
  if (payment) return `order ${payment.orderNumber}`;
  if (booking) return `the programme booking of ${booking.name}`;
  return null;
}

export const duplicateTransaction = () =>
  conflict('DUPLICATE_TRANSACTION', 'This transaction ID has already been submitted.', {
    upiTransactionId: 'This transaction ID has already been submitted.',
  });

/**
 * Refuses a purchase or booking that was just saved if its transaction ID is already in use; the
 * caller then deletes it. Checking after saving means two simultaneous submissions always see each
 * other: at worst both are refused, but both are never accepted.
 */
export async function assertTransactionUnused(transactionId: string, self: Types.ObjectId): Promise<void> {
  if (await transactionUsedBy(transactionId, self, 'active')) throw duplicateTransaction();
}

/** Refuses to accept a purchase or booking whose transaction was already accepted for something else. */
export async function assertTransactionNotAccepted(transactionId: string, self: Types.ObjectId): Promise<void> {
  const usedBy = await transactionUsedBy(transactionId, self, 'accepted');
  if (usedBy) throw conflict('DUPLICATE_TRANSACTION', `This transaction ID was already accepted for ${usedBy}.`);
}

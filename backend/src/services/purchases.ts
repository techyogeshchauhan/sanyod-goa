import { randomInt } from 'node:crypto';
import type { Types } from 'mongoose';
import { Book } from '../models/Book';
import { Course } from '../models/Course';
import { CourseVideo } from '../models/CourseVideo';
import { Entitlement } from '../models/Entitlement';
import { Order } from '../models/Order';
import { Payment, type PaymentDoc } from '../models/Payment';
import { getSettingsCached } from '../models/Settings';
import { User } from '../models/User';
import { ORDER_NUMBER_PREFIX } from '../shared/constants';
import type { CreatePaymentInput } from '../shared/schemas/purchases';
import type { SessionAdmin, SessionUser } from '../shared/types/auth';
import type { BookPurchaseStatus, CoursePurchaseStatus, ItemType, OrderStatus, PaymentStatus } from '../shared/types/catalog';
import { courseAccessEnd } from '../shared/utils/dates';
import type { Lang } from '../shared/utils/i18n';
import { formatRupees } from '../shared/utils/text';
import { canPay } from '../shared/utils/upi';
import { AppError, badRequest, conflict, notFound } from '../utils/errors';
import { sendMailBriefly, sendMailInBackground } from './email/mailer';
import { adminNotificationEmail } from './email/templates/adminNotification';
import {
  orderStatusEmail,
  paymentApprovedEmail,
  paymentRejectedEmail,
  purchaseConfirmationEmail,
} from './email/templates/orders';
import { rememberLang, textIn } from './language';
import { payToForBook, payToForCourse } from './payTo';
import { deleteStored, saveUpload } from './storage';
import { assertTransactionNotAccepted, assertTransactionUnused, duplicateTransaction } from './transactionIds';

export async function adminNotifyAddress(): Promise<string> {
  const settings = await getSettingsCached();
  return settings.adminNotifyEmail?.trim() ?? '';
}

/** ORD + YYYYMMDDHHMMSS (India time) + 3 random digits, as generateOrderNumber() in PHP. */
export function generateOrderNumber(now = new Date()): string {
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  const stamp = ist.toISOString().replace(/[-:T]/g, '').slice(0, 14);
  return `${ORDER_NUMBER_PREFIX}${stamp}${randomInt(100, 1000)}`;
}

const isDuplicateKey = (err: unknown): err is { code: number; keyPattern?: Record<string, unknown> } =>
  typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000;

/** Runs `create` with a new order number, and with another one if that is taken: two in the same second clash 1 time in 900. */
export async function withOrderNumber<T>(create: (orderNumber: string) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await create(generateOrderNumber());
    } catch (err) {
      if (attempt >= 5 || !isDuplicateKey(err) || !err.keyPattern?.orderNumber) throw err;
    }
  }
}

/** Price of an item in paise and where it is paid, decided by the server (never by the form). */
async function priceItem(itemType: ItemType, slug: string) {
  const settings = await getSettingsCached();
  if (itemType === 'course') {
    const course = await Course.findOne({ slug, isPublished: true });
    if (!course) throw notFound('Course not found');
    if (!(await CourseVideo.exists({ course: course._id, isPublished: true }))) {
      throw badRequest('This course has no lessons yet, so it is not available for purchase.');
    }
    return { item: course._id, record: course, title: course.title, amount: course.price, payTo: payToForCourse(course, settings) };
  }
  const book = await Book.findOne({ slug, isPublished: true });
  if (!book) throw notFound('Book not found');
  const amount = itemType === 'book_pdf' ? book.pricePdf : book.priceHardcopy;
  if (amount == null) throw badRequest('This book is not available for purchase yet.');
  if (itemType === 'book_hardcopy' && book.hardcopyAvailable === false) throw badRequest('The hard book is currently not available.');
  return { item: book._id, record: book, title: book.title, amount, payTo: payToForBook(itemType === 'book_pdf' ? 'pdf' : 'hardcopy', settings) };
}

export async function createPayment(
  user: SessionUser,
  input: CreatePaymentInput,
  screenshot: Express.Multer.File | undefined,
  lang: Lang,
): Promise<{ payment: PaymentDoc; emailSent: boolean }> {
  if (!screenshot) throw badRequest('Please upload your payment screenshot', { screenshot: 'Please upload your payment screenshot' });
  const { item, record, title, amount, payTo } = await priceItem(input.itemType, input.itemSlug);

  // Block a second purchase while one is pending or after it was approved (PHP disabled the buttons).
  // Course access ends after a year, so for courses the access decides (below), not an old approved payment.
  const blocking: PaymentStatus[] = input.itemType === 'course' ? ['pending'] : ['pending', 'approved'];
  const existing = await Payment.findOne({ user: user.id, itemType: input.itemType, item, status: { $in: blocking } });
  if (existing) {
    throw conflict(
      existing.status === 'approved' ? 'ALREADY_PURCHASED' : 'PAYMENT_PENDING',
      existing.status === 'approved'
        ? 'You have already purchased this item.'
        : 'Your payment for this item is already under review. Please wait for admin approval.',
    );
  }

  // Access granted another way (approved hard copy, or a manual grant by the admin).
  if (input.itemType !== 'book_hardcopy' && (await hasEntitlement(user.id, input.itemType, item))) {
    throw conflict('ALREADY_PURCHASED', 'You already have access to this item.');
  }
  if (input.itemType === 'course') {
    await Payment.updateMany({ user: user.id, itemType: 'course', item, status: 'approved' }, { $unset: { activePurchaseKey: '' } });
  }

  if (!canPay(payTo)) {
    throw badRequest('Payment details are not configured yet. Please contact the site administrator.');
  }

  const activePurchaseKey = `${user.id}:${input.itemType}:${String(item)}`;
  let screenshotKey: string | undefined;
  let payment: PaymentDoc | null = null;
  try {
    screenshotKey = await saveUpload('private', 'screenshots', screenshot, 'payment');
    for (let attempt = 0; attempt < 3 && !payment; attempt++) {
      try {
        payment = await Payment.create({
          user: user.id,
          itemType: input.itemType,
          item,
          amount,
          paymentMethod: input.itemType === 'course' ? input.paymentMethod : 'upi',
          upiTransactionId: input.upiTransactionId,
          paidToUpiId: payTo.upiId,
          screenshot: screenshotKey,
          activePurchaseKey,
          orderNumber: generateOrderNumber(),
          shippingAddress: input.itemType === 'book_hardcopy' ? input.shippingAddress : undefined,
        });
      } catch (err) {
        if (isDuplicateKey(err) && err.keyPattern?.orderNumber) continue; // order number clash: retry
        throw err;
      }
    }
    if (!payment) throw new AppError(500, 'ORDER_NUMBER', 'Could not create the order. Please try again.');
    await assertTransactionUnused(input.upiTransactionId, payment._id);

    if (input.itemType === 'book_hardcopy') {
      const order = await Order.create({
        orderNumber: payment.orderNumber,
        user: user.id,
        book: item,
        payment: payment._id,
        amount,
        shippingAddress: input.shippingAddress,
        status: 'pending',
        statusHistory: [{ status: 'pending' }],
      });
      payment.order = order._id;
      await payment.save();
    }
  } catch (err) {
    if (payment) await Payment.deleteOne({ _id: payment._id });
    await deleteStored('private', screenshotKey);
    if (isDuplicateKey(err) && err.keyPattern?.activePurchaseKey) {
      throw conflict('PURCHASE_PENDING', 'A purchase for this item is already being processed. Please check your orders.');
    }
    if (isDuplicateKey(err) && err.keyPattern?.upiTransactionId) throw duplicateTransaction();
    throw err;
  }

  rememberLang(user.id, lang);
  const emailSent = await sendMailBriefly(
    purchaseConfirmationEmail({
      to: user.email,
      name: user.name,
      lang,
      kind: input.itemType,
      title: textIn(record, 'title', lang),
      orderNumber: payment.orderNumber,
      amount,
      transactionId: input.upiTransactionId,
      date: new Date(),
    }),
  );
  sendMailInBackground(
    adminNotificationEmail(await adminNotifyAddress(), `New Order Received - ${payment.orderNumber}`, {
      Order: payment.orderNumber,
      Customer: `${user.name} (${user.email})`,
      Item: title,
      Type: input.itemType,
      Amount: formatRupees(amount),
      'Transaction ID': input.upiTransactionId,
      'Paid to': payTo.upiId || 'QR code',
    }),
  );
  return { payment, emailSent };
}

// ---- Purchase status ---------------------------------------------------------

export async function bookPurchaseStatus(userId: string, bookId: Types.ObjectId | string): Promise<BookPurchaseStatus> {
  const [pdf, hard, access] = await Promise.all([
    Payment.findOne({ user: userId, item: bookId, itemType: 'book_pdf' }).sort({ createdAt: -1 }),
    Payment.findOne({ user: userId, item: bookId, itemType: 'book_hardcopy' }).sort({ createdAt: -1 }),
    hasEntitlement(userId, 'book_pdf', bookId),
  ]);
  const order = hard?.order ? await Order.findById(hard.order, 'status') : null;
  return {
    pdf: pdf?.status ?? null,
    hardcopy: hard?.status ?? null,
    hardcopyOrderStatus: (order?.status as OrderStatus | undefined) ?? null,
    canRead: access,
  };
}

export async function coursePurchaseStatus(userId: string, courseId: Types.ObjectId | string): Promise<CoursePurchaseStatus> {
  const [latest, grant] = await Promise.all([
    Payment.findOne({ user: userId, item: courseId, itemType: 'course' }).sort({ createdAt: -1 }),
    Entitlement.findOne({ user: userId, item: courseId, itemType: 'course' }),
  ]);
  const canWatch = grant != null && !hasEnded(grant);
  return { status: canWatch ? 'approved' : (latest?.status ?? null), canWatch, expiresAt: grant?.expiresAt?.toISOString() ?? null };
}

export const hasEnded = (grant: { expiresAt?: Date | null }) => grant.expiresAt != null && grant.expiresAt <= new Date();

export async function hasEntitlement(userId: string, itemType: 'book_pdf' | 'course', item: Types.ObjectId | string): Promise<boolean> {
  const found = await Entitlement.exists({
    user: userId,
    itemType,
    item,
    $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
  });
  return Boolean(found);
}

// ---- Admin review ------------------------------------------------------------

/** What a purchase unlocks: an approved hard copy also unlocks the PDF (D-06). */
const unlocks = (payment: PaymentDoc): 'course' | 'book_pdf' => (payment.itemType === 'course' ? 'course' : 'book_pdf');

/**
 * Opens what an approved payment bought: a course for one year, a book PDF without an end date.
 * Access with an end date that exists already is renewed: from now if it is over, otherwise by another year
 * (with `extend: false` it is left as it is; the grant returned then belongs to another payment).
 */
export async function grantAccess(payment: PaymentDoc, { extend = true } = {}) {
  const now = new Date();
  const itemType = unlocks(payment);
  const key = { user: payment.user, itemType, item: payment.item };
  const expiresAt = itemType === 'course' ? courseAccessEnd(now) : null;
  const { upsertedCount } = await Entitlement.updateOne(key, { $setOnInsert: { ...key, payment: payment._id, grantedAt: now, expiresAt } }, { upsert: true });
  if (!upsertedCount) {
    const renewed = await Entitlement.findOneAndUpdate({ ...key, expiresAt: { $lte: now } }, { $set: { grantedAt: now, expiresAt, payment: payment._id } }, { returnDocument: 'after' });
    if (renewed) return renewed;
  }
  const grant = await Entitlement.findOne(key).orFail();
  if (!upsertedCount && extend && grant.expiresAt) {
    grant.expiresAt = courseAccessEnd(grant.expiresAt);
    grant.payment = payment._id;
    await grant.save();
  }
  return grant;
}

/** Removes the access a payment gave, unless another approved payment of the user also covers it. */
async function withdrawAccess(payment: PaymentDoc) {
  const grant = await Entitlement.findOne({ payment: payment._id });
  if (!grant) return;
  const others = await Payment.find({
    _id: { $ne: payment._id },
    user: payment.user,
    item: payment.item,
    itemType: { $in: unlocks(payment) === 'course' ? ['course'] : ['book_pdf', 'book_hardcopy'] },
    status: 'approved',
  }).sort({ reviewedAt: -1 });
  // Access with an end date: only a payment whose own year is still running counts.
  const endOf = (p: PaymentDoc) => (grant.expiresAt ? courseAccessEnd(p.reviewedAt ?? new Date(0)) : null);
  const other = others.find((p) => !hasEnded({ expiresAt: endOf(p) }));
  if (other) await Entitlement.updateOne({ _id: grant._id }, { $set: { payment: other._id, expiresAt: endOf(other) } });
  else await grant.deleteOne();
}

async function itemTitle(payment: PaymentDoc, lang: Lang): Promise<string> {
  const doc = payment.itemType === 'course' ? await Course.findById(payment.item, 'title i18n') : await Book.findById(payment.item, 'title i18n');
  return textIn(doc, 'title', lang);
}

/** Whom to write to about a purchase, and in which language. */
async function customerOf(userId: Types.ObjectId): Promise<{ to: string; name: string; lang: Lang } | null> {
  const user = await User.findById(userId, 'name email lang');
  return user && { to: user.email, name: user.name, lang: user.lang ?? 'en' };
}

export async function approvePayment(paymentId: string, admin: SessionAdmin): Promise<PaymentDoc> {
  const payment = await Payment.findById(paymentId);
  if (!payment) throw notFound('Payment not found');
  if (payment.status === 'approved') return payment;
  await assertTransactionNotAccepted(payment.upiTransactionId, payment._id);
  let approved: PaymentDoc | null;
  try {
    // Of several approvals at the same moment (a double click, two admins) only one changes the payment
    // and gives access; the others find it approved already.
    approved = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $ne: 'approved' } },
      {
        $set: {
          status: 'approved',
          activePurchaseKey: `${String(payment.user)}:${payment.itemType}:${String(payment.item)}`,
          reviewedBy: admin.id,
          reviewedAt: new Date(),
        },
        $unset: { rejectionReason: '' },
      },
      { returnDocument: 'after' },
    );
  } catch (err) {
    if (isDuplicateKey(err) && err.keyPattern?.activePurchaseKey) {
      throw conflict('PURCHASE_ACTIVE', 'Another active purchase already exists for this item.');
    }
    throw err;
  }
  if (!approved) return Payment.findById(payment._id).orFail();
  const grant = await grantAccess(approved);
  if (payment.order) {
    await Order.updateOne(
      { _id: payment.order, status: { $in: ['pending', 'cancelled'] } },
      { $set: { status: 'processing' }, $push: { statusHistory: { status: 'processing', at: new Date(), by: admin.id } } },
    );
  }
  const customer = await customerOf(payment.user);
  if (customer) {
    sendMailInBackground(
      paymentApprovedEmail({ ...customer, kind: payment.itemType, title: await itemTitle(payment, customer.lang), orderNumber: payment.orderNumber, accessUntil: grant.expiresAt }),
    );
  }
  return approved;
}

export async function rejectPayment(paymentId: string, admin: SessionAdmin, reason?: string): Promise<PaymentDoc> {
  const payment = await Payment.findById(paymentId);
  if (!payment) throw notFound('Payment not found');
  const wasApproved = payment.status === 'approved';
  payment.status = 'rejected';
  payment.activePurchaseKey = undefined;
  payment.reviewedBy = admin.id as unknown as Types.ObjectId;
  payment.reviewedAt = new Date();
  payment.rejectionReason = reason || undefined;
  await payment.save();
  if (wasApproved) await withdrawAccess(payment);
  if (payment.order) {
    await Order.updateOne(
      { _id: payment.order },
      { $set: { status: 'cancelled' }, $push: { statusHistory: { status: 'cancelled', at: new Date(), by: admin.id } } },
    );
  }
  const customer = await customerOf(payment.user);
  if (customer) {
    sendMailInBackground(paymentRejectedEmail({ ...customer, title: await itemTitle(payment, customer.lang), orderNumber: payment.orderNumber, reason }));
  }
  return payment;
}

export async function updateOrderStatus(
  orderId: string,
  admin: SessionAdmin,
  update: { status: OrderStatus; courier?: string; trackingNumber?: string; notify?: boolean },
) {
  const order = await Order.findById(orderId);
  if (!order) throw notFound('Order not found');
  const changed = order.status !== update.status;
  // Only a paid order may be prepared, shipped or delivered.
  if (changed && ['processing', 'shipped', 'delivered'].includes(update.status)) {
    const payment = await Payment.findById(order.payment, 'status');
    if (payment?.status !== 'approved') {
      throw conflict('PAYMENT_NOT_APPROVED', 'Approve the payment for this order before processing or shipping it.');
    }
  }
  order.status = update.status;
  if (update.courier !== undefined) order.courier = update.courier || undefined;
  if (update.trackingNumber !== undefined) order.trackingNumber = update.trackingNumber || undefined;
  if (changed) order.statusHistory.push({ status: update.status, at: new Date(), by: admin.id as unknown as Types.ObjectId });
  await order.save();
  if (changed && update.notify !== false && ['shipped', 'delivered', 'cancelled'].includes(update.status)) {
    const [customer, book] = await Promise.all([customerOf(order.user), Book.findById(order.book, 'title i18n')]);
    if (customer) {
      sendMailInBackground(
        orderStatusEmail({
          ...customer,
          title: textIn(book, 'title', customer.lang),
          orderNumber: order.orderNumber,
          status: update.status,
          courier: order.courier,
          trackingNumber: order.trackingNumber,
        }),
      );
    }
  }
  return order;
}

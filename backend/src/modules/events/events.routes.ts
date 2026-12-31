import { Router } from 'express';
import { requireUser, sessionUser } from '../../middleware/auth';
import { paymentLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { Event } from '../../models/Event';
import { EventBooking, type EventBookingDoc } from '../../models/EventBooking';
import { i18nOf } from '../../models/i18n';
import { getSettingsCached } from '../../models/Settings';
import { eventBookingSchema, type EventBookingInput } from '../../shared/schemas/purchases';
import type { EventBookingSummary } from '../../shared/types/catalog';
import { hasPassed, startOfTodayInIndia } from '../../shared/utils/dates';
import { formatRupees } from '../../shared/utils/text';
import { canPay } from '../../shared/utils/upi';
import { sendMailInBackground } from '../../services/email/mailer';
import { adminNotificationEmail } from '../../services/email/templates/adminNotification';
import { eventBookingEmail } from '../../services/email/templates/orders';
import { cached } from '../../services/cache';
import { payToForEvent } from '../../services/payTo';
import { adminNotifyAddress } from '../../services/purchases';
import { assertTransactionUnused, duplicateTransaction } from '../../services/transactionIds';
import { asyncHandler } from '../../utils/asyncHandler';
import { badRequest, conflict, notFound } from '../../utils/errors';
import { toEventSummary } from '../catalog/serializers';

export const eventsRouter = Router();
export const eventBookingsRouter = Router();

/** programes.php (login-only on live: Q18): programmes that can still be booked. */
eventsRouter.get(
  '/',
  requireUser,
  asyncHandler(async (_req, res) => {
    const data = await cached('events:list', async () => {
      const settings = await getSettingsCached();
      return (
        await Event.find({ isPublished: true, $or: [{ startDate: null }, { startDate: { $gte: startOfTodayInIndia() } }] }).sort({
          category: 1,
          sortOrder: 1,
          createdAt: 1,
        })
      ).map((e) => toEventSummary(e, settings));
    });
    res.json({ data });
  }),
);

/** Booking modal: name, email, phone and the UPI transaction ID; confirmed by the admin. */
eventBookingsRouter.post(
  '/',
  requireUser,
  paymentLimiter,
  validate({ body: eventBookingSchema }),
  asyncHandler(async (req, res) => {
    const input = req.body as EventBookingInput;
    const event = await Event.findOne({ slug: input.eventSlug, isPublished: true });
    if (!event) throw notFound('Event not found');
    if (hasPassed(event.startDate)) {
      throw conflict('EVENT_PASSED', 'This programme has already taken place, so it can no longer be booked. If you have already paid, please contact us.');
    }
    const payTo = payToForEvent(event, await getSettingsCached());
    if (!canPay(payTo)) {
      throw badRequest('Event payment details are not configured yet. Please contact the site administrator.');
    }
    let booking: EventBookingDoc | null = null;
    try {
      booking = await EventBooking.create({
        event: event._id,
        user: sessionUser(req).id,
        name: input.name,
        email: input.email,
        phone: input.phone,
        amount: event.price,
        upiTransactionId: input.upiTransactionId,
        paidToUpiId: payTo.upiId,
      });
      await assertTransactionUnused(input.upiTransactionId, booking._id);
    } catch (err) {
      if (booking) await EventBooking.deleteOne({ _id: booking._id });
      if ((err as { code?: number }).code === 11000) throw duplicateTransaction();
      throw err;
    }
    const info = {
      eventTitle: event.title,
      dateText: event.dateText ?? '',
      timeText: event.timeText ?? '',
      location: event.location ?? '',
      amount: event.price,
      transactionId: input.upiTransactionId,
    };
    // To the account, not the typed address: anyone could have emails sent to a stranger.
    sendMailInBackground(eventBookingEmail({ to: sessionUser(req).email, name: input.name, status: 'pending', ...info }));
    sendMailInBackground(
      adminNotificationEmail(await adminNotifyAddress(), `New event booking - ${event.title}`, {
        Event: event.title,
        Date: `${info.dateText} ${info.timeText}`,
        Name: input.name,
        Email: input.email,
        Phone: input.phone,
        Amount: formatRupees(event.price),
        'Transaction ID': input.upiTransactionId,
        'Paid to': payTo.upiId || 'QR code',
      }),
    );
    res.status(201).json({ data: { id: String(booking._id), message: 'Booking details submitted successfully!' } });
  }),
);

eventBookingsRouter.get(
  '/',
  requireUser,
  asyncHandler(async (req, res) => {
    const list = await EventBooking.find({ user: sessionUser(req).id }).sort({ createdAt: -1 }).populate('event', 'title dateText i18n');
    const data: EventBookingSummary[] = list.map((b) => {
      const ev = b.event as unknown as { title?: string; dateText?: string; i18n?: unknown } | null;
      return {
        id: String(b._id),
        eventTitle: ev?.title ?? '',
        dateText: ev?.dateText ?? '',
        ...i18nOf(ev, { title: 'eventTitle', dateText: 'dateText' }),
        amount: b.amount,
        upiTransactionId: b.upiTransactionId,
        status: b.status ?? 'pending',
        createdAt: (b as unknown as { createdAt: Date }).createdAt.toISOString(),
      };
    });
    res.json({ data });
  }),
);

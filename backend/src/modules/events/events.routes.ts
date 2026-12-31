import { Router } from 'express';
import type { Types } from 'mongoose';
import { activeUser, requireUser, sessionUser } from '../../middleware/auth';
import { paymentLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { Event, type EventDoc } from '../../models/Event';
import { EventBooking, type EventBookingDoc } from '../../models/EventBooking';
import { EVENT_PAGE_TEXTS, i18nOf } from '../../models/i18n';
import { getSettingsCached } from '../../models/Settings';
import { Topic } from '../../models/Topic';
import { eventBookingSchema, type EventBookingInput } from '../../shared/schemas/purchases';
import type { BookingCreated, BookingStatus, EventBookingSummary, EventDetail, EventDetailResponse, MyBooking } from '../../shared/types/catalog';
import { hasPassed } from '../../shared/utils/dates';
import { formatRupees } from '../../shared/utils/text';
import { canPay } from '../../shared/utils/upi';
import { sendMailInBackground } from '../../services/email/mailer';
import { adminNotificationEmail } from '../../services/email/templates/adminNotification';
import { eventBookingEmail } from '../../services/email/templates/orders';
import { langOf, rememberLang, textIn } from '../../services/language';
import { browserCache, cached } from '../../services/cache';
import { payToForEvent } from '../../services/payTo';
import { adminNotifyAddress } from '../../services/purchases';
import { assertTransactionUnused, duplicateTransaction } from '../../services/transactionIds';
import { asyncHandler } from '../../utils/asyncHandler';
import { badRequest, conflict, notFound } from '../../utils/errors';
import { toEventSummary } from '../catalog/serializers';
import { bookableEvents } from './bookable';

export const eventsRouter = Router();
export const eventBookingsRouter = Router();

/** A booking that takes a seat: waiting for review or confirmed. */
const ACTIVE = { status: { $in: ['pending', 'confirmed'] satisfies BookingStatus[] } };

/** programes.php: programmes that can still be booked. Public since D-35; booking needs a login. */
eventsRouter.get(
  '/',
  browserCache(),
  asyncHandler(async (_req, res) => {
    res.json({ data: await cached('events:list', async () => (await bookableEvents()).map(toEventSummary)) });
  }),
);

/** A published programme by slug (cached), without anything about the viewer or the free seats. */
function publishedEvent(slug: string) {
  return cached(`event:${slug}`, async () => {
    const event = await Event.findOne({ slug, isPublished: true });
    if (!event) return null;
    const [topics, settings] = await Promise.all([
      Topic.find({ _id: { $in: event.topics }, isPublished: true }, 'slug title i18n section').sort({ sortOrder: 1, createdAt: 1 }),
      getSettingsCached(),
    ]);
    const detail: EventDetail = {
      ...toEventSummary(event),
      ...i18nOf(event, EVENT_PAGE_TEXTS),
      details: event.details ?? '',
      topics: topics.map((t) => ({ section: t.section, slug: t.slug, title: t.title, ...i18nOf(t, ['title']) })),
    };
    return { detail, payTo: payToForEvent(event, settings), startDate: event.startDate?.toISOString() ?? null, capacity: event.capacity ?? null };
  });
}

const isFull = async (eventId: string | Types.ObjectId, capacity: number | null | undefined) =>
  capacity != null && (await EventBooking.countDocuments({ event: eventId, ...ACTIVE })) >= capacity;

const createdAt = (b: EventBookingDoc) => (b as unknown as { createdAt: Date }).createdAt.toISOString();

/** The viewer's active booking of a programme, a confirmed one first. Only then is the joining link read. */
async function myBooking(userId: string, eventId: string): Promise<MyBooking | null> {
  const list = await EventBooking.find({ event: eventId, user: userId, ...ACTIVE }).sort({ createdAt: -1 });
  const booking = list.find((b) => b.status === 'confirmed') ?? list[0];
  if (!booking) return null;
  const event = booking.status === 'confirmed' ? await Event.findById(eventId, 'joinUrl') : null;
  return { status: booking.status ?? 'pending', createdAt: createdAt(booking), joinUrl: event?.joinUrl || null };
}

/** The programme's own page. Past programmes keep theirs, so shared links and joining links go on working. */
eventsRouter.get(
  '/:slug',
  asyncHandler(async (req, res) => {
    const found = await publishedEvent(req.params.slug ?? '');
    if (!found) throw notFound('Programme not found');
    const user = await activeUser(req);
    const [full, booking] = await Promise.all([isFull(found.detail.id, found.capacity), user ? myBooking(user.id, found.detail.id) : null]);
    const data: EventDetailResponse = { event: found.detail, payTo: found.payTo, state: hasPassed(found.startDate) ? 'closed' : full ? 'full' : 'open', booking };
    res.json({ data });
  }),
);

type NewBooking = Pick<EventBookingInput, 'name' | 'email' | 'phone'> & { event: Types.ObjectId; user: string; amount: number };

/** With a transaction ID: saved for an admin to check. A full programme still accepts it, because the customer has already paid. */
async function savePaidBooking(booking: NewBooking, upiTransactionId: string, paidToUpiId: string): Promise<EventBookingDoc> {
  let saved: EventBookingDoc | null = null;
  try {
    saved = await EventBooking.create({ ...booking, upiTransactionId, paidToUpiId });
    await assertTransactionUnused(upiTransactionId, saved._id);
    return saved;
  } catch (err) {
    if (saved) await EventBooking.deleteOne({ _id: saved._id });
    if ((err as { code?: number }).code === 11000) throw duplicateTransaction();
    throw err;
  }
}

/**
 * A free programme: nothing to verify, so the booking is confirmed at once. One seat per account, while
 * there are seats. Both rules are checked after saving, so that two requests at the same moment see each other.
 */
async function saveFreeBooking(booking: NewBooking, event: EventDoc): Promise<EventBookingDoc> {
  const saved = await EventBooking.create({ ...booking, status: 'confirmed', reviewedAt: new Date() });
  const others = await EventBooking.exists({ event: event._id, user: booking.user, _id: { $ne: saved._id }, ...ACTIVE });
  const tooMany = event.capacity != null && (await EventBooking.countDocuments({ event: event._id, ...ACTIVE })) > event.capacity;
  if (others || tooMany) {
    await EventBooking.deleteOne({ _id: saved._id });
    throw others ? conflict('ALREADY_BOOKED', 'You have already booked this programme.') : conflict('EVENT_FULL', 'This programme is fully booked.');
  }
  await Event.updateOne({ _id: event._id }, { $inc: { enrolledCount: 1 } });
  return saved;
}

eventBookingsRouter.post(
  '/',
  requireUser,
  paymentLimiter,
  validate({ body: eventBookingSchema }),
  asyncHandler(async (req, res) => {
    const input = req.body as EventBookingInput;
    const event = await Event.findOne({ slug: input.eventSlug, isPublished: true }).select('+joinUrl');
    if (!event) throw notFound('Programme not found');
    if (hasPassed(event.startDate)) {
      throw conflict('EVENT_PASSED', 'This programme has already taken place, so it can no longer be booked. If you have already paid, please contact us.');
    }
    const booking: NewBooking = { event: event._id, user: sessionUser(req).id, name: input.name, email: input.email, phone: input.phone, amount: event.price };
    const transactionId = input.upiTransactionId;
    let saved: EventBookingDoc;
    let paidTo = '';
    if (transactionId) {
      const payTo = payToForEvent(event, await getSettingsCached());
      if (event.price > 0 && !canPay(payTo)) throw badRequest('Event payment details are not configured yet. Please contact the site administrator.');
      paidTo = payTo.upiId;
      saved = await savePaidBooking(booking, transactionId, paidTo);
    } else if (event.price > 0) {
      const message = 'This programme has a price. Please pay first and enter the transaction ID.';
      throw badRequest(message, { upiTransactionId: message });
    } else {
      saved = await saveFreeBooking(booking, event);
    }

    const status = saved.status ?? 'pending';
    const lang = langOf(req);
    rememberLang(sessionUser(req).id, lang);
    sendMailInBackground(
      eventBookingEmail({
        to: sessionUser(req).email, // not the typed address: anyone could have emails sent to a stranger
        name: input.name,
        lang,
        status,
        joinUrl: event.joinUrl ?? '',
        eventTitle: textIn(event, 'title', lang),
        dateText: textIn(event, 'dateText', lang),
        timeText: textIn(event, 'timeText', lang),
        location: textIn(event, 'location', lang),
        amount: event.price,
        transactionId: transactionId ?? '',
      }),
    );
    sendMailInBackground(
      adminNotificationEmail(await adminNotifyAddress(), `New event booking - ${event.title}`, {
        Event: event.title,
        Date: `${event.dateText ?? ''} ${event.timeText ?? ''}`,
        Name: input.name,
        Email: input.email,
        Phone: input.phone,
        ...(transactionId
          ? { Amount: formatRupees(event.price), 'Transaction ID': transactionId, 'Paid to': paidTo || 'QR code' }
          : { Amount: 'Free programme (confirmed automatically)' }),
      }),
    );
    const data: BookingCreated = {
      id: String(saved._id),
      status,
      message: status === 'confirmed' ? 'Your seat is confirmed!' : 'Booking details submitted successfully!',
    };
    res.status(201).json({ data });
  }),
);

/** The user's own bookings, newest first. */
eventBookingsRouter.get(
  '/',
  requireUser,
  asyncHandler(async (req, res) => {
    const list = await EventBooking.find({ user: sessionUser(req).id }).sort({ createdAt: -1 }).populate('event', 'slug title dateText timeText i18n joinUrl');
    const data: EventBookingSummary[] = list.map((b) => {
      const ev = b.event as unknown as Partial<EventDoc> | null;
      const status = b.status ?? 'pending';
      return {
        id: String(b._id),
        eventSlug: ev?.slug ?? '',
        eventTitle: ev?.title ?? '',
        dateText: ev?.dateText ?? '',
        timeText: ev?.timeText ?? '',
        ...i18nOf(ev, { title: 'eventTitle', dateText: 'dateText', timeText: 'timeText' }),
        amount: b.amount,
        upiTransactionId: b.upiTransactionId ?? '',
        status,
        joinUrl: (status === 'confirmed' && ev?.joinUrl) || null,
        createdAt: createdAt(b),
      };
    });
    res.json({ data });
  }),
);

import { Router } from 'express';
import type { Model } from 'mongoose';
import { validate } from '../../middleware/validate';
import { Article } from '../../models/Article';
import { Book } from '../../models/Book';
import { ChannelVideo } from '../../models/ChannelVideo';
import { Consultation } from '../../models/Consultation';
import { Course } from '../../models/Course';
import { CourseVideo } from '../../models/CourseVideo';
import { Doctor } from '../../models/Doctor';
import { Entitlement } from '../../models/Entitlement';
import { Event } from '../../models/Event';
import { EventBooking } from '../../models/EventBooking';
import { ContactMessage, GuidanceRequest, NewsletterSubscriber } from '../../models/FormSubmissions';
import { GalleryPhoto } from '../../models/GalleryPhoto';
import { Order } from '../../models/Order';
import { Payment } from '../../models/Payment';
import { getSettingsCached } from '../../models/Settings';
import { Topic } from '../../models/Topic';
import { User } from '../../models/User';
import { ACCESS_ENDING_DAYS } from '../../shared/constants';
import { kpiQuerySchema, searchQuerySchema } from '../../shared/schemas/admin';
import type { AdminKpis, KpiRange, SearchHit, SearchKind, SectionFigures } from '../../shared/types/admin';
import { startOfTodayInIndia } from '../../shared/utils/dates';
import { announcementState } from '../../services/announcement';
import { cached } from '../../services/cache';
import { lastChannelCheck } from '../../services/youtube/sync';
import { loadKpis } from '../../services/kpis';
import { asyncHandler } from '../../utils/asyncHandler';
import { iso, searchFilter } from './helpers';

export const insightsRouter = Router();

/** Customers change these figures too, so they are kept only this long (an admin's own change clears them at once). */
const FIGURES_TTL_MS = 15_000;
const DAY_MS = 86_400_000;

insightsRouter.get(
  '/kpis',
  validate({ query: kpiQuerySchema }),
  asyncHandler(async (req, res) => {
    const range = req.query.range as KpiRange;
    res.json({ data: (await cached(`admin:kpis:${range}`, () => loadKpis(range), FIGURES_TTL_MS)) satisfies AdminKpis });
  }),
);

// ---- Figures of every section ----------------------------------------------------

/** How many documents have each value of a field, e.g. { pending: 3, approved: 12 }. */
async function counts(model: Model<any>, field: string, match: Record<string, unknown> = {}): Promise<Record<string, number>> {
  const rows = await model.aggregate<{ _id: unknown; n: number }>([{ $match: match }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }]);
  return Object.fromEntries(rows.map((r) => [String(r._id), r.n]));
}

async function sectionFigures(): Promise<SectionFigures> {
  const now = new Date();
  const since = new Date(now.getTime() - 30 * DAY_MS);
  const recent = { createdAt: { $gte: since } };
  const paid = { amount: { $gt: 0 } };
  const today = startOfTodayInIndia(now);
  const oldest = (model: Model<any>, filter: object) =>
    model.findOne(filter, 'createdAt').sort({ createdAt: 1 }).lean<{ createdAt: Date } | null>();
  const received = (model: Model<any>, status: string) =>
    model.aggregate<{ total: number; n: number }>([
      { $match: { status, reviewedAt: { $gte: since }, ...paid } },
      { $group: { _id: null, total: { $sum: '$amount' }, n: { $sum: 1 } } },
    ]);

  const [waiting, oldestPayment, approved, rejected, orders, oldestOrder, consultations, bookings, bookedMoney, contact, guidance, contact30, guidance30] =
    await Promise.all([
      Payment.countDocuments({ status: 'pending' }),
      oldest(Payment, { status: 'pending' }),
      received(Payment, 'approved'),
      Payment.countDocuments({ status: 'rejected', reviewedAt: { $gte: since } }),
      counts(Order, 'status'),
      oldest(Order, { status: 'processing' }),
      counts(Consultation, 'status'),
      counts(EventBooking, 'status'),
      received(EventBooking, 'confirmed'),
      ContactMessage.countDocuments({ status: 'new' }),
      GuidanceRequest.countDocuments({ status: 'new' }),
      ContactMessage.countDocuments(recent),
      GuidanceRequest.countDocuments(recent),
    ]);
  const [books, withoutPdf, booksSold, courses, lessons, taught, topics, hiddenTopics, articles, doctors, events, users, newUsers, activeUsers] =
    await Promise.all([
      counts(Book, 'isPublished'),
      Book.countDocuments({ isPublished: true, pdf: { $in: [null, ''] } }),
      Payment.countDocuments({ status: 'approved', reviewedAt: { $gte: since }, itemType: { $ne: 'course' }, ...paid }),
      counts(Course, 'isPublished'),
      CourseVideo.countDocuments({ isPublished: true }),
      CourseVideo.distinct('course', { isPublished: true }),
      counts(Topic, 'section', { isPublished: true }),
      Topic.countDocuments({ isPublished: false }),
      counts(Article, 'isPublished'),
      counts(Doctor, 'isActive'),
      Event.aggregate<{ _id: string; n: number }>([
        {
          $group: {
            _id: {
              $switch: {
                branches: [
                  { case: { $eq: ['$isPublished', false] }, then: 'hidden' },
                  { case: { $not: ['$startDate'] }, then: 'anytime' },
                  { case: { $lt: ['$startDate', today] }, then: 'past' },
                ],
                default: 'upcoming',
              },
            },
            n: { $sum: 1 },
          },
        },
      ]),
      counts(User, 'isActive', { deletedAt: null }),
      User.countDocuments({ ...recent, deletedAt: null }),
      User.countDocuments({ lastLoginAt: { $gte: since } }),
    ]);
  const soon = new Date(now.getTime() + ACCESS_ENDING_DAYS * DAY_MS);
  const [open, ending, ended, newsletter, subscribers30, untaught, gallery, videos, channelCheck, settings] = await Promise.all([
    Entitlement.countDocuments({ $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] }),
    Entitlement.countDocuments({ expiresAt: { $gt: now, $lte: soon } }),
    Entitlement.countDocuments({ expiresAt: { $ne: null, $lte: now } }),
    counts(NewsletterSubscriber, 'isActive'),
    NewsletterSubscriber.countDocuments({ isActive: true, subscribedAt: { $gte: since } }),
    Course.countDocuments({ isPublished: true, _id: { $nin: taught } }),
    counts(GalleryPhoto, 'isPublished'),
    counts(ChannelVideo, 'status'),
    lastChannelCheck(),
    getSettingsCached(),
  ]);
  const event = Object.fromEntries(events.map((e) => [e._id, e.n]));

  return {
    payments: { waiting, oldestWaiting: iso(oldestPayment?.createdAt), approved30: approved[0]?.n ?? 0, received30: approved[0]?.total ?? 0, rejected30: rejected },
    orders: { toShip: orders.processing ?? 0, oldestToShip: iso(oldestOrder?.createdAt), onTheWay: orders.shipped ?? 0, delivered: orders.delivered ?? 0 },
    consultations: {
      waiting: consultations.pending ?? 0,
      confirmed: consultations.confirmed ?? 0,
      total: Object.values(consultations).reduce((a, b) => a + b, 0),
    },
    bookings: { waiting: bookings.pending ?? 0, confirmed: bookings.confirmed ?? 0, received30: bookedMoney[0]?.total ?? 0 },
    messages: { contact, guidance, received30: contact30 + guidance30 },
    books: { published: books.true ?? 0, hidden: books.false ?? 0, withoutPdf, sold30: booksSold },
    courses: { published: courses.true ?? 0, hidden: courses.false ?? 0, lessons, withoutLessons: untaught },
    topics: { darshan: topics.darshan ?? 0, health: topics.health ?? 0, hidden: hiddenTopics },
    articles: { published: articles.true ?? 0, hidden: articles.false ?? 0 },
    doctors: { published: doctors.true ?? 0, hidden: doctors.false ?? 0 },
    events: { upcoming: event.upcoming ?? 0, anytime: event.anytime ?? 0, past: event.past ?? 0, hidden: event.hidden ?? 0 },
    gallery: { published: gallery.true ?? 0, hidden: gallery.false ?? 0 },
    videos: {
      published: videos.published ?? 0,
      waiting: videos.new ?? 0,
      hidden: videos.hidden ?? 0,
      daysSinceCheck: channelCheck && Math.floor((now.getTime() - channelCheck.getTime()) / DAY_MS),
    },
    users: {
      total: Object.values(users).reduce((a, b) => a + b, 0),
      new30: newUsers,
      active30: activeUsers,
      inactive: users.false ?? 0,
    },
    access: { active: open, endingSoon: ending, ended },
    newsletter: { active: newsletter.true ?? 0, new30: subscribers30, unsubscribed: newsletter.false ?? 0 },
    announcement: announcementState(settings),
  };
}

insightsRouter.get(
  '/sections',
  asyncHandler(async (_req, res) => {
    res.json({ data: await cached('admin:sections', sectionFigures, FIGURES_TTL_MS) });
  }),
);

// ---- Search in every section -------------------------------------------------------

/** Per kind: enough to recognise the right one; the list page shows the rest. */
const HITS = 5;
const title = (v: unknown) => (v && typeof v === 'object' && 'title' in v ? String(v.title) : '');

insightsRouter.get(
  '/search',
  validate({ query: searchQuerySchema }),
  asyncHandler(async (req, res) => {
    const q = String(req.query.q);
    /** Newest matches of a model. */
    const find = (model: Model<any>, fields: string[], columns: string, populate?: [string, string]) => {
      const query = model.find(searchFilter(q, fields), `${columns} createdAt`).sort({ createdAt: -1 }).limit(HITS);
      return populate ? query.populate(populate[0], populate[1]) : query;
    };
    const [users, payments, orders, bookings, consultations, contact, guidance, books, courses, events, doctors, topics, articles] = await Promise.all([
      find(User, ['name', 'email'], 'name email isActive'),
      find(Payment, ['orderNumber', 'upiTransactionId'], 'orderNumber upiTransactionId status user', ['user', 'name email']),
      find(Order, ['orderNumber', 'trackingNumber', 'shippingAddress.fullName', 'shippingAddress.phone'], 'orderNumber status trackingNumber shippingAddress', ['book', 'title']),
      find(EventBooking, ['name', 'email', 'phone', 'upiTransactionId'], 'name email status event', ['event', 'title']),
      find(Consultation, ['patientName', 'patientEmail', 'patientPhone'], 'patientName patientEmail medicalIssue status'),
      find(ContactMessage, ['name', 'email', 'subject'], 'name email subject status'),
      find(GuidanceRequest, ['name', 'email'], 'name email status'),
      find(Book, ['title', 'author', 'i18n.hi.title'], 'title author'),
      find(Course, ['title', 'i18n.hi.title'], 'title'),
      find(Event, ['title', 'location', 'i18n.hi.title'], 'title location'),
      find(Doctor, ['name', 'i18n.hi.name'], 'name qualification'),
      find(Topic, ['title', 'i18n.hi.title'], 'title section'),
      find(Article, ['title', 'i18n.hi.title'], 'title'),
    ]);
    const hits = (kind: SearchKind, docs: any[], of: (d: any) => Omit<SearchHit, 'kind' | 'id'>): SearchHit[] =>
      docs.map((d) => ({ kind, id: String(d._id), ...of(d) }));
    const data: SearchHit[] = [
      ...hits('user', users, (u) => ({ title: u.name, detail: u.email, find: u.email, status: u.isActive === false ? 'inactive' : undefined })),
      ...hits('payment', payments, (p) => ({ title: p.orderNumber, detail: [p.user?.name, p.upiTransactionId].filter(Boolean).join(', '), find: p.orderNumber, status: p.status })),
      ...hits('order', orders, (o) => ({ title: o.orderNumber, detail: [o.shippingAddress?.fullName, title(o.book), o.trackingNumber].filter(Boolean).join(', '), find: o.orderNumber, status: o.status })),
      ...hits('booking', bookings, (b) => ({ title: b.name, detail: title(b.event) || b.email, find: b.email, status: b.status })),
      ...hits('consultation', consultations, (c) => ({ title: c.patientName, detail: c.medicalIssue, find: c.patientEmail, status: c.status })),
      ...hits('message', contact, (m) => ({ title: m.name, detail: m.subject, find: m.email, status: m.status })),
      ...hits('guidance', guidance, (m) => ({ title: m.name, detail: 'Free consultation request', find: m.email, status: m.status })),
      ...hits('book', books, (b) => ({ title: b.title, detail: b.author ?? '', find: b.title })),
      ...hits('course', courses, (c) => ({ title: c.title, detail: '', find: c.title })),
      ...hits('event', events, (e) => ({ title: e.title, detail: e.location ?? '', find: e.title })),
      ...hits('doctor', doctors, (d) => ({ title: d.name, detail: d.qualification ?? '', find: d.name })),
      ...hits('topic', topics, (t) => ({ title: t.title, detail: t.section === 'health' ? 'Health' : 'Darshan', find: t.title })),
      ...hits('article', articles, (a) => ({ title: a.title, detail: '', find: a.title })),
    ];
    res.json({ data });
  }),
);

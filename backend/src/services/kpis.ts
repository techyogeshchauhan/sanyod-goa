import type { Types } from 'mongoose';
import { Book } from '../models/Book';
import { Course } from '../models/Course';
import { Event } from '../models/Event';
import { EventBooking } from '../models/EventBooking';
import { Payment } from '../models/Payment';
import { User } from '../models/User';
import { VisitDay } from '../models/VisitDay';
import type { AdminKpis, DayRange, KpiRange, KpiTotals, SaleSource } from '../shared/types/admin';
import type { ItemType } from '../shared/types/catalog';
import { addDays, endOfDayInIndia, indiaDay, startOfDayInIndia } from '../shared/utils/dates';

/** Payments an admin made up to give access for free (POST /entitlements). */
export const MANUAL_GRANT = /^MANUAL-/;
/** Set when an admin takes bought access away: that is no review of a payment. */
export const REVOKED_REASON = 'Access revoked by admin';

const DAYS = { '7d': 7, '30d': 30, '90d': 91 } as const;
const HOUR_MS = 3_600_000;
const SOURCES: SaleSource[] = ['book_pdf', 'book_hardcopy', 'course', 'programme'];

const yearBefore = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - 1); // 29 February becomes 1 March
  return d.toISOString().slice(0, 10);
};

/** The periods of the chart, oldest first, and the same stretch of time before them. */
export function kpiPeriods(range: KpiRange, now = new Date()) {
  const today = indiaDay(now);
  const periods: DayRange[] = [];
  if (range === '12m') {
    let month = `${addDays(yearBefore(`${today.slice(0, 7)}-01`), 31).slice(0, 7)}-01`;
    while (month <= today) {
      const next = `${addDays(month, 31).slice(0, 7)}-01`;
      periods.push({ from: month, to: next > today ? today : addDays(next, -1) });
      month = next;
    }
  } else {
    const step = range === '90d' ? 7 : 1;
    for (let day = addDays(today, 1 - DAYS[range]); day <= today; day = addDays(day, step)) periods.push({ from: day, to: addDays(day, step - 1) });
  }
  const days = { from: periods[0]?.from ?? today, to: today };
  const shift = (day: string) => (range === '12m' ? yearBefore(day) : addDays(day, -DAYS[range]));
  const before = { from: shift(days.from), to: shift(days.to) };
  // Only as much of its last day as has passed of today: half a day is not compared with a whole one.
  const beforeEnd = new Date(startOfDayInIndia(before.to).getTime() + (now.getTime() - startOfDayInIndia(today).getTime()));
  const unit = range === '12m' ? ('month' as const) : range === '90d' ? ('week' as const) : ('day' as const);
  return { unit, periods, days, before, beforeEnd };
}

interface SaleRow {
  _id: { day: string; type?: ItemType; item: Types.ObjectId };
  revenue: number;
  sales: number;
}

/** When a sale counts: the moment it was accepted; records from the old site without one, when it came in. */
const ACCEPTED_AT = { $ifNull: ['$reviewedAt', '$createdAt'] };
const dayOf = (at: unknown) => ({ $dateToString: { date: at, format: '%Y-%m-%d', timezone: 'Asia/Kolkata' } });
const between = (field: string, spans: [Date, Date][]) => ({ $or: spans.map(([from, to]) => ({ [field]: { $gte: from, $lte: to } })) });

function salesPerDay(kind: 'payment' | 'booking', spans: [Date, Date][]): Promise<SaleRow[]> {
  const pipeline = [
    { $match: { status: kind === 'payment' ? 'approved' : 'confirmed', amount: { $gt: 0 } } },
    { $set: { at: ACCEPTED_AT } },
    { $match: between('at', spans) },
    {
      $group: {
        _id: { day: dayOf('$at'), ...(kind === 'payment' ? { type: '$itemType', item: '$item' } : { item: '$event' }) },
        revenue: { $sum: '$amount' },
        sales: { $sum: 1 },
      },
    },
  ];
  return kind === 'payment' ? Payment.aggregate<SaleRow>(pipeline) : EventBooking.aggregate<SaleRow>(pipeline);
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? (sorted[mid] as number) : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

const inDays = (day: string, { from, to }: DayRange) => day >= from && day <= to;
const sum = <T>(rows: T[], of: (row: T) => number) => rows.reduce((n, row) => n + of(row), 0);

async function titles(rows: { kind: 'book' | 'course' | 'programme'; id: string }[]): Promise<Map<string, string>> {
  const ids = (kind: string) => rows.filter((r) => r.kind === kind).map((r) => r.id);
  const docs = await Promise.all([
    Book.find({ _id: { $in: ids('book') } }, 'title'),
    Course.find({ _id: { $in: ids('course') } }, 'title'),
    Event.find({ _id: { $in: ids('programme') } }, 'title'),
  ]);
  return new Map(docs.flat().map((d) => [String(d._id), d.title]));
}

/** Figures of the admin dashboard for the last 7 days, 30 days, 13 weeks or 12 months. */
export async function loadKpis(range: KpiRange, now = new Date()): Promise<AdminKpis> {
  const { unit, periods, days, before, beforeEnd } = kpiPeriods(range, now);
  const spans: [Date, Date][] = [
    [startOfDayInIndia(days.from), endOfDayInIndia(days.to)],
    [startOfDayInIndia(before.from), beforeEnd],
  ];
  const [payments, bookings, users, visits, reviews, firstUser, firstPayment, firstVisit, paidEver, bookedEver] = await Promise.all([
    salesPerDay('payment', spans),
    salesPerDay('booking', spans),
    User.aggregate<{ _id: string; n: number }>([{ $match: between('createdAt', spans) }, { $group: { _id: dayOf('$createdAt'), n: { $sum: 1 } } }]),
    VisitDay.find({ _id: { $gte: before.from, $lte: days.to } }).lean(),
    Payment.find(
      {
        ...between('reviewedAt', spans),
        status: { $in: ['approved', 'rejected'] },
        rejectionReason: { $ne: REVOKED_REASON },
        upiTransactionId: { $not: MANUAL_GRANT },
      },
      'createdAt reviewedAt',
    ).lean<{ createdAt: Date; reviewedAt: Date }[]>(),
    User.findOne({}, 'createdAt').sort({ createdAt: 1 }).lean<{ createdAt: Date }>(),
    Payment.findOne({}, 'createdAt').sort({ createdAt: 1 }).lean<{ createdAt: Date }>(),
    VisitDay.findOne().sort({ _id: 1 }).lean(),
    Payment.aggregate<{ revenue: number; sales: number }>([
      { $match: { status: 'approved', amount: { $gt: 0 } } },
      { $group: { _id: null, revenue: { $sum: '$amount' }, sales: { $sum: 1 } } },
    ]),
    EventBooking.aggregate<{ revenue: number; sales: number }>([
      { $match: { status: 'confirmed', amount: { $gt: 0 } } },
      { $group: { _id: null, revenue: { $sum: '$amount' }, sales: { $sum: 1 } } },
    ]),
  ]);

  const sales = [...payments, ...bookings].map((r) => ({
    day: r._id.day,
    source: (r._id.type ?? 'programme') as SaleSource,
    item: String(r._id.item),
    revenue: r.revenue,
    sales: r.sales,
  }));
  const reviewed = reviews
    .map((p) => ({ day: indiaDay(p.reviewedAt), hours: (p.reviewedAt.getTime() - p.createdAt.getTime()) / HOUR_MS }))
    .filter((r) => r.hours > 0); // the old site stored no review time: there both are the same

  const totals = (span: DayRange): KpiTotals => {
    const sold = sales.filter((s) => inDays(s.day, span));
    const revenue = sum(sold, (s) => s.revenue);
    const count = sum(sold, (s) => s.sales);
    return {
      revenue,
      sales: count,
      averageSale: count ? Math.round(revenue / count) : null,
      newUsers: sum(
        users.filter((u) => inDays(u._id, span)),
        (u) => u.n,
      ),
      visits: sum(
        visits.filter((v) => inDays(v._id, span)),
        (v) => v.visitors,
      ),
      reviewHours: median(reviewed.filter((r) => inDays(r.day, span)).map((r) => r.hours)),
    };
  };

  // Without records from before the earlier period, "+100%" would only say that the site is new.
  const earliest = Math.min(...[firstUser, firstPayment].map((d) => d?.createdAt.getTime() ?? Infinity));
  const earlier = totals(before);
  const known = earliest <= startOfDayInIndia(before.from).getTime();
  const visitsKnown = firstVisit != null && firstVisit._id <= before.from;

  const current = sales.filter((s) => inDays(s.day, days));
  const best = new Map<string, Omit<AdminKpis['top'][number], 'title'>>();
  for (const s of current) {
    const kind = s.source === 'course' || s.source === 'programme' ? s.source : ('book' as const);
    const row = best.get(s.item) ?? { kind, id: s.item, revenue: 0, sales: 0 };
    row.revenue += s.revenue;
    row.sales += s.sales;
    best.set(s.item, row);
  }
  const top = [...best.values()].sort((a, b) => b.revenue - a.revenue || b.sales - a.sales).slice(0, 5);
  const names = await titles(top);

  return {
    range,
    unit,
    days,
    now: totals(days),
    before: {
      ...before,
      revenue: known ? earlier.revenue : null,
      sales: known ? earlier.sales : null,
      averageSale: known ? earlier.averageSale : null,
      newUsers: known ? earlier.newUsers : null,
      visits: visitsKnown ? earlier.visits : null,
      reviewHours: known ? earlier.reviewHours : null,
    },
    periods: periods.map((p) => ({ ...p, ...totals(p) })),
    sources: SOURCES.map((source) => {
      const rows = current.filter((s) => s.source === source);
      return { source, revenue: sum(rows, (s) => s.revenue), sales: sum(rows, (s) => s.sales) };
    }),
    top: top.map((t) => ({ ...t, title: names.get(t.id) ?? '(deleted item)' })),
    allTime: {
      revenue: (paidEver[0]?.revenue ?? 0) + (bookedEver[0]?.revenue ?? 0),
      sales: (paidEver[0]?.sales ?? 0) + (bookedEver[0]?.sales ?? 0),
    },
  };
}

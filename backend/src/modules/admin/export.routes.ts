import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { Consultation, type ConsultationDoc } from '../../models/Consultation';
import { EventBooking, type EventBookingDoc } from '../../models/EventBooking';
import { Order, type OrderDoc } from '../../models/Order';
import { Payment, type PaymentDoc } from '../../models/Payment';
import { User, type UserDoc } from '../../models/User';
import { exportParamSchema, exportQuerySchema, type ExportQuery } from '../../shared/schemas/admin';
import type { ExportKind } from '../../shared/types/admin';
import { endOfDayInIndia, startOfDayInIndia } from '../../shared/utils/dates';
import { asyncHandler } from '../../utils/asyncHandler';
import { csvLine, indiaTime } from '../../utils/csv';
import { audit } from './helpers';
import { userFilter } from './people.routes';
import { orderFilter, paymentFilter, populatePayment, toAdminOrder, toAdminPayment } from './sales.routes';
import { bookingFilter, consultationFilter, toAdminBooking, toAdminConsultation } from './services.routes';

/** The lists of the panel as spreadsheet files (CSV, opens in Excel). */
export const exportRouter = Router();

type Cell = string | number | null | undefined;
interface Sheet {
  head: string[];
  rows: AsyncIterable<Cell[]>;
}

const ITEM = { book_pdf: 'Book (PDF)', book_hardcopy: 'Book (hard copy)', course: 'Course' } as const;
const rupees = (paise: number) => paise / 100;

async function* rowsOf<D, R>(docs: AsyncIterable<D>, toRow: (doc: D) => R): AsyncGenerator<R> {
  for await (const doc of docs) yield toRow(doc);
}

const SHEETS: Record<ExportKind, (q: ExportQuery, arrived: object) => Promise<Sheet>> = {
  payments: async (q, arrived) => {
    const docs = populatePayment(Payment.find({ $and: [await paymentFilter(q), arrived] })).sort({ createdAt: -1 }).cursor() as AsyncIterable<PaymentDoc>;
    return {
      head: ['Order', 'Received', 'Customer', 'Email', 'Item', 'Type', 'Amount (Rs)', 'Transaction ID', 'Paid to', 'Status', 'Reviewed', 'Reviewed by', 'Reason'],
      rows: rowsOf(docs, (d) => {
        const p = toAdminPayment(d);
        return [p.orderNumber, indiaTime(p.createdAt), p.user?.name, p.user?.email, p.itemTitle, ITEM[p.itemType], rupees(p.amount), p.upiTransactionId, p.paidToUpiId, p.status, indiaTime(p.reviewedAt), p.reviewedBy, p.rejectionReason];
      }),
    };
  },
  orders: async (q, arrived) => {
    const docs = Order.find({ $and: [await orderFilter(q), arrived] })
      .sort({ createdAt: -1 })
      .populate('user', 'name email')
      .populate('book', 'title')
      .populate('payment', 'status')
      .cursor() as AsyncIterable<OrderDoc>;
    return {
      head: ['Order', 'Received', 'Customer', 'Email', 'Book', 'Amount (Rs)', 'Payment', 'Order status', 'Courier', 'Tracking number', 'Ship to', 'Phone', 'Address', 'Landmark', 'City', 'State', 'PIN code'],
      rows: rowsOf(docs, (d) => {
        const o = toAdminOrder(d);
        const a = o.shippingAddress;
        return [o.orderNumber, indiaTime(o.createdAt), o.user?.name, o.user?.email, o.bookTitle, rupees(o.amount), o.paymentStatus, o.status, o.courier, o.trackingNumber, a.fullName, a.phone, a.address, a.landmark, a.city, a.state, a.pincode];
      }),
    };
  },
  bookings: async (q, arrived) => {
    const docs = EventBooking.find({ $and: [bookingFilter(q), arrived] }).sort({ createdAt: -1 }).populate('event', 'title').cursor() as AsyncIterable<EventBookingDoc>;
    return {
      head: ['Received', 'Programme', 'Name', 'Email', 'Phone', 'Amount (Rs)', 'Transaction ID', 'Paid to', 'Status'],
      rows: rowsOf(docs, (d) => {
        const b = toAdminBooking(d);
        return [indiaTime(b.createdAt), b.eventTitle, b.name, b.email, b.phone, rupees(b.amount), b.upiTransactionId, b.paidToUpiId, b.status];
      }),
    };
  },
  consultations: async (q, arrived) => {
    const docs = Consultation.find({ $and: [consultationFilter(q), arrived] }).sort({ createdAt: -1 }).populate('doctor', 'name').cursor() as AsyncIterable<ConsultationDoc>;
    return {
      // No symptoms or notes: health details stay in the panel.
      head: ['Received', 'Doctor', 'Patient', 'Email', 'Phone', 'Appointment day', 'Preferred time', 'Status'],
      rows: rowsOf(docs, (d) => {
        const c = toAdminConsultation(d);
        return [indiaTime(c.createdAt), c.doctorName, c.patientName, c.patientEmail, c.patientPhone, indiaTime(c.appointmentDate).slice(0, 10), c.preferredTime, c.status];
      }),
    };
  },
  users: async (q, arrived) => {
    const docs = User.find({ $and: [userFilter(q), arrived] }).sort({ createdAt: -1 }).cursor() as AsyncIterable<UserDoc & { createdAt: Date }>;
    return {
      head: ['Name', 'Email', 'Registered', 'Last login', 'Status'],
      rows: rowsOf(docs, (u) => [u.name, u.email, indiaTime(u.createdAt), indiaTime(u.lastLoginAt), u.isActive === false ? 'inactive' : 'active']),
    };
  },
};

exportRouter.get(
  '/export/:kind',
  validate({ params: exportParamSchema, query: exportQuerySchema }),
  asyncHandler(async (req, res) => {
    const kind = req.params.kind as ExportKind;
    const q = req.query as unknown as ExportQuery;
    const arrived =
      q.from || q.to ? { createdAt: { ...(q.from ? { $gte: startOfDayInIndia(q.from) } : {}), ...(q.to ? { $lte: endOfDayInIndia(q.to) } : {}) } } : {};
    const { head, rows } = await SHEETS[kind](q, arrived);
    // Collected first: a failure half way must not look like a complete file.
    const lines = [csvLine(head)];
    for await (const row of rows) lines.push(csvLine(row));
    await audit(req, 'export.download', kind, undefined, { rows: lines.length - 1, ...(q.from ? { from: q.from } : {}), ...(q.to ? { to: q.to } : {}) });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${[kind, q.from, q.to].filter(Boolean).join('-')}.csv"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(`\uFEFF${lines.join('\r\n')}\r\n`); // the mark at the start makes Excel read Hindi correctly
  }),
);

import type { DashboardStats } from '@shared/types/admin';

/** Work that waits for a person. The sidebar and the dashboard list it in this same order. */
export interface WorkItem {
  to: string;
  icon: string;
  /** Sidebar label. */
  label: string;
  /** Dashboard line: what the count is of. */
  title: string;
  /** Dashboard link text while something is waiting. */
  action: string;
  /** List filter the dashboard link opens with (see useLinkedStatus). */
  status?: string;
  count: (s: DashboardStats) => number;
  detail: (s: DashboardStats) => string;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const WORK: WorkItem[] = [
  {
    to: '/admin/payments',
    icon: 'fas fa-money-check-alt',
    label: 'Payments',
    title: 'Payments to review',
    action: 'Review payments',
    status: 'pending',
    count: (s) => s.pendingPayments.book_pdf + s.pendingPayments.book_hardcopy + s.pendingPayments.course,
    detail: ({ pendingPayments: p }) =>
      [
        p.book_pdf && plural(p.book_pdf, 'book PDF', 'book PDFs'),
        p.book_hardcopy && plural(p.book_hardcopy, 'hard copy', 'hard copies'),
        p.course && plural(p.course, 'course', 'courses'),
      ]
        .filter(Boolean)
        .join(', '),
  },
  {
    to: '/admin/orders',
    icon: 'fas fa-truck',
    label: 'Book Orders',
    title: 'Books to ship',
    action: 'Ship books',
    status: 'processing',
    count: (s) => s.ordersByStatus.processing,
    detail: () => 'Paid for, not sent yet',
  },
  {
    to: '/admin/consultations',
    icon: 'fas fa-stethoscope',
    label: 'Consultations',
    title: 'Consultation requests',
    action: 'Answer requests',
    status: 'pending',
    count: (s) => s.pendingConsultations,
    detail: () => 'Patients waiting for an appointment',
  },
  {
    to: '/admin/bookings',
    icon: 'fas fa-ticket-alt',
    label: 'Event Bookings',
    title: 'Event bookings',
    action: 'Confirm bookings',
    status: 'pending',
    count: (s) => s.pendingBookings,
    detail: () => 'Guests waiting for a confirmation',
  },
  {
    // No filter: the count covers both tabs of the Messages page.
    to: '/admin/messages',
    icon: 'fas fa-envelope',
    label: 'Messages',
    title: 'New messages',
    action: 'Read messages',
    count: (s) => s.newMessages,
    detail: () => 'Contact form and free consultation requests',
  },
];

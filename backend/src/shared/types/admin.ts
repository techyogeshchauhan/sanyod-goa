// Admin API data shapes (money in paise, dates as ISO strings).
import type { EXPORT_KINDS, KPI_RANGES } from '../constants';
import type { AdminRole } from './auth';
import type {
  Address,
  Award,
  BookingStatus,
  ConsultationStatus,
  DoctorCategory,
  EventCategory,
  ItemType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PreferredTime,
} from './catalog';
import type { ArticleKind, TopicKind, TopicSection } from './content';
import type { CourseType, LessonKind, Nature } from './course';
import type { Translated } from '../utils/i18n';

export type KpiRange = (typeof KPI_RANGES)[number];
export type ExportKind = (typeof EXPORT_KINDS)[number];

export interface DashboardStats {
  users: number;
  newUsersThisMonth: number;
  pendingPayments: Record<ItemType, number>;
  ordersByStatus: Record<OrderStatus, number>;
  pendingConsultations: number;
  pendingBookings: number;
  newMessages: number;
  revenueThisMonth: number;
  revenueTotal: number;
  recentPayments: AdminPayment[];
}

/** Visitors of one day ("2026-12-31", India). */
export interface VisitorDay {
  day: string;
  visitors: number;
  /** Of these, here for the first time. */
  newVisitors: number;
}

export interface AdminVisits {
  total: number;
  days: VisitorDay[];
}

/** Sums for one stretch of time. Money in paise. Programme bookings count as sales once they are confirmed. */
export interface KpiTotals {
  revenue: number;
  /** Purchases that brought money in: free access and free programmes are left out. */
  sales: number;
  /** null: nothing was sold. */
  averageSale: number | null;
  newUsers: number;
  /** Each browser counts once a day. */
  visits: number;
  /** Median hours from a payment's arrival to its review; null: none was reviewed. */
  reviewHours: number | null;
}

/** First and last day in India ("2026-12-31"), both included. */
export interface DayRange {
  from: string;
  to: string;
}

export type SaleSource = ItemType | 'programme';

export interface AdminKpis {
  range: KpiRange;
  /** Length of one entry of `periods`. */
  unit: 'day' | 'week' | 'month';
  days: DayRange;
  now: KpiTotals;
  /** The same length of time before, up to the same time of day. A figure is null when the site was not counting it yet. */
  before: DayRange & { [K in keyof KpiTotals]: KpiTotals[K] | null };
  /** Oldest first. */
  periods: (DayRange & KpiTotals)[];
  sources: { source: SaleSource; revenue: number; sales: number }[];
  /** Best sellers of the period; a book's PDF and hard copy count together. */
  top: { kind: 'book' | 'course' | 'programme'; id: string; title: string; revenue: number; sales: number }[];
  allTime: { revenue: number; sales: number };
}

/** Figures for every part of the panel: the "All sections" list and the line on top of each list page. */
export interface SectionFigures {
  payments: { waiting: number; oldestWaiting: string | null; approved30: number; received30: number; rejected30: number };
  orders: { toShip: number; oldestToShip: string | null; onTheWay: number; delivered: number };
  consultations: { waiting: number; confirmed: number; total: number };
  bookings: { waiting: number; confirmed: number; received30: number };
  messages: { contact: number; guidance: number; received30: number };
  books: { published: number; hidden: number; withoutPdf: number; sold30: number };
  courses: { published: number; hidden: number; lessons: number; withoutLessons: number };
  topics: { darshan: number; health: number; hidden: number };
  articles: { published: number; hidden: number };
  doctors: { published: number; hidden: number };
  events: { upcoming: number; anytime: number; past: number; hidden: number };
  gallery: { published: number; hidden: number };
  /** Of the YouTube channel. daysSinceCheck: since it was last read successfully; null = never. */
  videos: { published: number; waiting: number; hidden: number; daysSinceCheck: number | null };
  users: { total: number; new30: number; active30: number; inactive: number };
  access: { active: number; endingSoon: number; ended: number };
  newsletter: { active: number; new30: number; unsubscribed: number };
  announcement: AnnouncementState;
}

/** scheduled: starts later. ended: its last day is over. */
export type AnnouncementState = 'off' | 'scheduled' | 'on' | 'ended';

/** The message on top of every page of the website. Days are "2026-12-31" (India); '' = no limit. */
export interface AdminAnnouncement extends Translated {
  enabled: boolean;
  text: string;
  linkText: string;
  linkUrl: string;
  startDay: string;
  endDay: string;
  state: AnnouncementState;
}

/** Who can open a course or a book PDF, and until when. */
export interface AdminAccess {
  id: string;
  user: UserRef | null;
  itemType: 'book_pdf' | 'course';
  itemTitle: string;
  /** Given by an admin without a payment. */
  isGift: boolean;
  grantedAt: string;
  /** null: no end date. */
  expiresAt: string | null;
}

export type SearchKind = 'user' | 'payment' | 'order' | 'booking' | 'consultation' | 'message' | 'guidance' | 'book' | 'course' | 'event' | 'doctor' | 'topic' | 'article';

export interface SearchHit {
  kind: SearchKind;
  id: string;
  title: string;
  detail: string;
  /** Finds this record with the search box of its list page. */
  find: string;
  status?: string;
}

export interface UserRef {
  id: string;
  name: string;
  email: string;
}

export interface AdminPayment {
  id: string;
  orderNumber: string;
  user: UserRef | null;
  itemType: ItemType;
  itemId: string;
  itemTitle: string;
  amount: number;
  paymentMethod: PaymentMethod;
  upiTransactionId: string;
  /** UPI ID the customer was asked to pay; empty for older records. */
  paidToUpiId: string;
  status: PaymentStatus;
  rejectionReason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  orderId: string | null;
  shippingAddress: Address | null;
  createdAt: string;
}

export interface AdminOrder {
  id: string;
  orderNumber: string;
  user: UserRef | null;
  bookTitle: string;
  amount: number;
  paymentStatus: PaymentStatus | null;
  paymentId: string;
  status: OrderStatus;
  courier: string | null;
  trackingNumber: string | null;
  shippingAddress: Address;
  statusHistory: { status: OrderStatus; at: string }[];
  createdAt: string;
}

export interface AdminBook extends Translated {
  id: string;
  legacyId: number | null;
  slug: string;
  title: string;
  author: string;
  description: string;
  category: string;
  language: string;
  isFeatured: boolean;
  pricePdf: number | null;
  priceHardcopy: number | null;
  hardcopyAvailable: boolean;
  pages: number | null;
  publishedYear: number | null;
  rating: number | null;
  reviewCount: number | null;
  cover: string;
  hasPdf: boolean;
  awards: Award[];
  isPublished: boolean;
  sortOrder: number;
  sales: number;
  createdAt: string;
}

export interface AdminTopic extends Translated {
  id: string;
  section: TopicSection;
  kind: TopicKind;
  parentId: string | null;
  slug: string;
  title: string;
  summary: string;
  body: string;
  icon: string;
  image: string | null;
  lessonIds: string[];
  isPublished: boolean;
  sortOrder: number;
  articles: number;
}

/** A course lesson an admin can link to a topic. */
export interface AdminLesson {
  id: string;
  title: string;
  courseTitle: string;
}

export interface AdminArticle extends Translated {
  id: string;
  kind: ArticleKind;
  slug: string;
  title: string;
  summary: string;
  body: string;
  image: string | null;
  audio: string | null;
  youtubeId: string;
  topicIds: string[];
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface AdminCourse extends Translated {
  id: string;
  legacyId: number | null;
  slug: string;
  title: string;
  description: string;
  image: string;
  price: number;
  discountPercent: number;
  level: string;
  hasCertificate: boolean;
  type: CourseType;
  bookIds: string[];
  topicIds: string[];
  recommendedFor: Nature[];
  popularRank: number | null;
  upiId: string;
  qrImage: string | null;
  videoCount: number;
  isPublished: boolean;
  sortOrder: number;
  students: number;
  createdAt: string;
}

/** A course lesson. */
export interface AdminVideo extends Translated {
  id: string;
  kind: LessonKind;
  title: string;
  /** Empty unless it is a video. */
  youtubeId: string;
  body: string;
  hasPdf: boolean;
  isFree: boolean;
  recommendedFor: Nature[];
  durationSec: number | null;
  isPublished: boolean;
  sortOrder: number;
}

export interface AdminDoctor extends Translated {
  id: string;
  legacyIds: number[];
  slug: string;
  name: string;
  categories: ({ category: DoctorCategory; specialisations: string } & Translated)[];
  topicIds: string[];
  qualification: string;
  experienceYears: number | null;
  fee: number;
  bio: string;
  photo: string | null;
  hasCv: boolean;
  rating: number | null;
  isVerified: boolean;
  availabilityText: string;
  isActive: boolean;
  sortOrder: number;
}

export interface AdminConsultation {
  id: string;
  doctorId: string;
  doctorName: string;
  user: UserRef | null;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  patientAge: number;
  medicalIssue: string;
  appointmentDate: string;
  preferredTime: PreferredTime;
  symptoms: string;
  additionalNotes: string | null;
  status: ConsultationStatus;
  adminNotes: string | null;
  createdAt: string;
}

export interface AdminEvent extends Translated {
  id: string;
  legacyId: number | null;
  slug: string;
  title: string;
  category: EventCategory;
  description: string;
  details: string;
  topicIds: string[];
  joinUrl: string;
  badge: string;
  startDate: string | null;
  dateText: string;
  timeText: string;
  durationText: string;
  location: string;
  price: number;
  image: string | null;
  capacity: number | null;
  enrolledCount: number;
  rating: number | null;
  ctaLabel: 'Book Now' | 'Enroll Now';
  upiId: string;
  qrImage: string | null;
  isPublished: boolean;
  sortOrder: number;
  bookings: number;
}

export interface AdminBooking {
  id: string;
  eventId: string;
  eventTitle: string;
  user: UserRef | null;
  name: string;
  email: string;
  phone: string;
  amount: number;
  /** Empty for a free programme. */
  upiTransactionId: string;
  /** UPI ID the customer was asked to pay; empty for older records. */
  paidToUpiId: string;
  status: BookingStatus;
  createdAt: string;
}

export interface AdminUser {
  id: string;
  legacyId: number | null;
  name: string;
  email: string;
  isActive: boolean;
  /** Set when the personal data was deleted: only the name remains, for the sales records. */
  deletedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  payments: number;
}

/** What is stored under an email address, for a person who wants it deleted. */
export interface PersonalData {
  email: string;
  account: { id: string; name: string; createdAt: string } | null;
  /** Is deleted. */
  removes: { access: number; screenshots: number; consultations: number; messages: number; newsletter: number; freeBookings: number };
  /** Stays for the accounts, without email address and phone number. */
  keeps: { payments: number; orders: number; bookings: number };
  /** Must be finished before anything can be deleted. */
  open: { payments: number; orders: number; bookings: number };
}

/** Records older than the privacy policy allows. */
export interface OldData {
  consultations: number;
  messages: number;
  newsletter: number;
}

export interface AdminUserDetail extends AdminUser {
  purchases: AdminPayment[];
  entitlements: { id: string; itemType: 'book_pdf' | 'course'; itemId: string; itemTitle: string; grantedAt: string; expiresAt: string | null }[];
  consultations: number;
  bookings: number;
}

export interface AdminMessage {
  id: string;
  kind: 'contact' | 'guidance';
  name: string;
  email: string;
  subject: string;
  body: string;
  details: Record<string, string>;
  status: 'new' | 'read' | 'replied';
  createdAt: string;
}

export interface AdminSubscriber {
  id: string;
  email: string;
  isActive: boolean;
  subscribedAt: string;
}

export interface AdminSettings {
  upiIdDefault: string;
  upiIdBooks: string;
  /** The separate IDs still in use because no shared books ID has been saved yet; null once it has. */
  oldBookUpiIds: { pdf: string; hardcopy: string } | null;
  qrImageBooks: string;
  qrImageCourses: string;
  contactEmail: string;
  contactPhone: string;
  location: string;
  workingHours: { label: string; value: string }[];
  socialLinks: { facebook: string; twitter: string; instagram: string; linkedin: string };
  adminNotifyEmail: string;
  visitorsBefore: number;
}

export interface AdminAccount {
  id: string;
  username: string;
  name: string;
  email: string;
  role: AdminRole;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  adminUsername: string;
  action: string;
  entity: string;
  entityId: string | null;
  /** What changed (e.g. { status: 'approved' }); null for older entries. */
  details: Record<string, unknown> | null;
  createdAt: string;
}

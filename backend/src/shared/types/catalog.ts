// Public API data shapes (money always in paise, dates as ISO strings).
import type {
  BOOKING_STATUSES,
  CONSULTATION_STATUSES,
  DOCTOR_CATEGORIES,
  EVENT_CATEGORIES,
  ITEM_TYPES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  PREFERRED_TIMES,
} from '../constants';
import type { Translated } from '../utils/i18n';
import type { PayTo } from '../utils/upi';
import type { TopicLink } from './content';
import type { CourseSummary, LessonKind } from './course';

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type ItemType = (typeof ITEM_TYPES)[number];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type DoctorCategory = (typeof DOCTOR_CATEGORIES)[number];
export type EventCategory = (typeof EVENT_CATEGORIES)[number];
export type ConsultationStatus = (typeof CONSULTATION_STATUSES)[number];
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export type PreferredTime = (typeof PREFERRED_TIMES)[number];

export interface Address {
  fullName: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  landmark?: string;
}

export interface PublicSettings {
  contactEmail: string;
  contactPhone: string;
  location: string;
  workingHours: { label: string; value: string }[];
  socialLinks: { facebook: string; twitter: string; instagram: string; linkedin: string };
  /** Message on top of every page; null when there is none today. */
  announcement: SiteAnnouncement | null;
}

export interface SiteAnnouncement extends Translated {
  /** Changes with every edit: a visitor who closed the old message sees the new one. */
  id: string;
  text: string;
  /** Path on this site or a full web address; '' = no link. */
  linkUrl: string;
  linkText: string;
}

/** Visitor counter: each browser counts once. */
export interface VisitorCount {
  total: number;
  /** First day of the count ("2027-01-05"); null when a figure from before is included. */
  since: string | null;
}

// ---- Books -------------------------------------------------------------

/** A prize the book has won. */
export interface Award extends Translated {
  name: string;
  year: number | null;
}

export interface BookSummary extends Translated {
  id: string;
  legacyId: number | null;
  slug: string;
  title: string;
  author: string;
  cover: string;
  category: string;
  language: string;
  isFeatured: boolean;
  awards: Award[];
}

export interface BookDetail extends BookSummary {
  description: string;
  pricePdf: number | null;
  priceHardcopy: number | null;
  hardcopyAvailable: boolean;
  pages: number | null;
  publishedYear: number | null;
  rating: number | null;
  reviewCount: number | null;
  /** True when at least one available format has a price. */
  purchasable: boolean;
}

/** Latest purchase of each type by the logged-in user (null = never bought). */
export interface BookPurchaseStatus {
  pdf: PaymentStatus | null;
  hardcopy: PaymentStatus | null;
  hardcopyOrderStatus: OrderStatus | null;
  /** Approved PDF or hard copy: the PDF can be read. */
  canRead: boolean;
}

/** One choice of a filter in the Spiritual Library. */
export interface BookFilter extends Translated {
  value: string;
  label: string;
  /** Published books with this value. */
  count: number;
}
export interface BookFilters {
  categories: BookFilter[];
  languages: BookFilter[];
}

export interface BookDetailResponse {
  book: BookDetail;
  payTo: { pdf: PayTo; hardcopy: PayTo };
  purchase: BookPurchaseStatus | null;
}

// ---- Payments / orders -----------------------------------------------------

export interface PaymentSummary extends Translated {
  id: string;
  orderNumber: string;
  itemType: ItemType;
  itemTitle: string;
  itemSlug: string | null;
  amount: number;
  paymentMethod: PaymentMethod;
  upiTransactionId: string;
  status: PaymentStatus;
  rejectionReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface PaymentCreated {
  payment: PaymentSummary;
  emailSent: boolean;
}

export interface OrderSummary extends PaymentSummary {
  /** Shipping progress of a hard copy (null for digital items). */
  orderStatus: OrderStatus | null;
  courier: string | null;
  trackingNumber: string | null;
  shippingAddress: Address | null;
  cover: string | null;
}

// ---- Library ---------------------------------------------------------------

export interface LibraryBook extends BookDetail {
  purchasedAt: string;
  /** The order that granted access. */
  orderNumber: string | null;
  fileSizeBytes: number | null;
}

export interface LibraryCourse extends CourseSummary {
  purchasedAt: string;
  /** End of the access; null = no end date. */
  expiresAt: string | null;
  /** The access is over; the course can be bought again. */
  hasEnded: boolean;
}

// ---- Courses ---------------------------------------------------------------

export interface CourseDetail extends CourseSummary {
  description: string;
}

export interface CoursePurchaseStatus {
  status: PaymentStatus | null;
  canWatch: boolean;
  /** End of the access (in the past once it is over); null = no access yet, or no end date. */
  expiresAt: string | null;
}

export interface CourseDetailResponse {
  course: CourseDetail;
  /** Books the course is based on. */
  books: BookSummary[];
  payTo: PayTo;
  purchase: CoursePurchaseStatus | null;
}

/** A lesson in the list of a course. */
export interface CourseVideo extends Translated {
  id: string;
  order: number;
  kind: LessonKind;
  title: string;
  isFree: boolean;
  durationSec: number | null;
  canAccess: boolean;
  /** Only sent for a video the viewer may watch. */
  youtubeId?: string;
}

/** The text of a lesson, for viewers who may read it. */
export interface LessonText extends Translated {
  id: string;
  title: string;
  body: string;
}

// ---- Health ----------------------------------------------------------------

export interface DoctorSummary extends Translated {
  id: string;
  legacyIds: number[];
  slug: string;
  name: string;
  categories: ({ category: DoctorCategory; specialisations: string } & Translated)[];
  qualification: string;
  experienceYears: number | null;
  fee: number;
  photo: string | null;
  rating: number | null;
  isVerified: boolean;
  availabilityText: string;
}

export interface DoctorDetail extends DoctorSummary {
  bio: string;
  hasCv: boolean;
}

export interface ConsultationSummary extends Translated {
  id: string;
  doctorName: string;
  medicalIssue: string;
  appointmentDate: string;
  preferredTime: PreferredTime;
  status: ConsultationStatus;
  createdAt: string;
}

// ---- Programmes ------------------------------------------------------------

export interface EventSummary extends Translated {
  id: string;
  legacyId: number | null;
  slug: string;
  title: string;
  category: EventCategory;
  description: string;
  badge: string;
  dateText: string;
  timeText: string;
  durationText: string;
  location: string;
  /** 0 = free: booked without payment. */
  price: number;
  image: string | null;
  enrolledCount: number;
  rating: number | null;
  ctaLabel: string;
  topicIds: string[];
}

export interface EventDetail extends EventSummary {
  /** Full description with simple formatting. */
  details: string;
  topics: TopicLink[];
}

export interface EventDetailResponse {
  event: EventDetail;
  payTo: PayTo;
  /** closed: the start day is over; full: every seat is taken. */
  state: 'open' | 'full' | 'closed';
  /** The viewer's booking (a confirmed one first); null when there is none. */
  booking: MyBooking | null;
}

export interface MyBooking {
  status: BookingStatus;
  createdAt: string;
  /** Private link of an online programme, once the booking is confirmed. */
  joinUrl: string | null;
}

export interface EventBookingSummary extends Translated, MyBooking {
  id: string;
  eventSlug: string;
  eventTitle: string;
  dateText: string;
  timeText: string;
  amount: number;
  /** Empty for a free programme. */
  upiTransactionId: string;
}

export interface BookingCreated {
  id: string;
  /** confirmed at once for a free programme. */
  status: BookingStatus;
  message: string;
}

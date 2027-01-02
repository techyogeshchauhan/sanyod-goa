// Pure constants shared by backend and frontend (no Node APIs here).

export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_LENGTH = 72; // bcrypt input limit (bytes)
export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 100;

export const RESET_TOKEN_TTL_MINUTES = 60;
/** How long the link that confirms a new customer's email address works. */
export const CONFIRM_TOKEN_TTL_HOURS = 24;

export const ORDER_NUMBER_PREFIX = 'ORD';

export const CSRF_COOKIE_NAME = 'sanyod.csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';

export const ADMIN_ROLES = ['admin', 'superadmin'] as const;
export const PAYMENT_STATUSES = ['pending', 'approved', 'rejected'] as const;
export const ORDER_STATUSES = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'] as const;
/** Products bought through the UPI + screenshot flow. Events are booked separately (EventBooking). */
export const ITEM_TYPES = ['book_pdf', 'book_hardcopy', 'course'] as const;
/** What an approved payment unlocks (a hard copy also unlocks the PDF). */
export const ENTITLEMENT_TYPES = ['book_pdf', 'course'] as const;
export const DOCTOR_CATEGORIES = ['physical', 'mental', 'chronical'] as const;
export const EVENT_CATEGORIES = ['retreat', 'seminar', 'online'] as const;
/** Parts of the site that are built from topics (admin: "Darshan & Health topics"). */
export const TOPIC_SECTIONS = ['darshan', 'health'] as const;
/** topic: a subject; series: a series of teachings; teacher: a person's page with their teachings. */
export const TOPIC_KINDS = ['topic', 'series', 'teacher'] as const;
export const ARTICLE_KINDS = ['article', 'video', 'audio'] as const;
/** video: recorded lessons; book: based on one or more books; content: texts and PDFs to read. */
export const COURSE_TYPES = ['video', 'book', 'content'] as const;
/** Results of the personality test: the three doshas of the body and the three gunas of the mind. */
export const DOSHAS = ['vata', 'pitta', 'kapha'] as const;
export const GUNAS = ['sattva', 'rajas', 'tamas'] as const;
export const NATURES = [...DOSHAS, ...GUNAS] as const;
/** What a course lesson consists of. Any course can mix them. */
export const LESSON_KINDS = ['video', 'text', 'pdf'] as const;
/** The YouTube channel of Maharaj Ji (services/youtube). Shorts are upright and at most three minutes long. */
export const CHANNEL_VIDEO_KINDS = ['video', 'short'] as const;
/** Subjects of the video library, in the order of its filters. gita: the verse-by-verse series of Shorts. */
export const VIDEO_SUBJECTS = ['sankhya', 'meditation', 'life', 'yogis', 'india', 'gurukul', 'gita'] as const;
/** new: found on the channel, waits for an admin. Only published ones are on the website. */
export const CHANNEL_VIDEO_STATUSES = ['new', 'published', 'hidden'] as const;
/** Places in the rotating ring of the home page. */
export const RING_SIZE = 9;
/** YouTube allows its data to be kept this long without asking again. */
export const CHANNEL_DATA_DAYS = 30;
/** The admin panel warns when the last successful check of the channel is older than this. */
export const CHANNEL_WARN_DAYS = 3;
/** Icons (Font Awesome) a topic without a picture can use. */
export const TOPIC_ICONS = [
  'fas fa-om', 'fas fa-spa', 'fas fa-dharmachakra', 'fas fa-praying-hands', 'fas fa-book-open', 'fas fa-scroll', 'fas fa-user', 'fas fa-users',
  'fas fa-sun', 'fas fa-moon', 'fas fa-fire', 'fas fa-bolt', 'fas fa-wind', 'fas fa-tint', 'fas fa-seedling', 'fas fa-leaf', 'fas fa-mountain', 'fas fa-globe-asia',
  'fas fa-heart', 'fas fa-heartbeat', 'fas fa-brain', 'fas fa-eye', 'fas fa-child', 'fas fa-running', 'fas fa-utensils', 'fas fa-mortar-pestle', 'fas fa-stethoscope',
  'fas fa-balance-scale', 'fas fa-crown', 'fas fa-coins', 'fas fa-link', 'fas fa-ghost', 'fas fa-ban', 'fas fa-cloud', 'fas fa-star', 'fas fa-lightbulb',
] as const;
export const PREFERRED_TIMES = ['morning', 'afternoon', 'evening', 'any'] as const;
export const CONSULTATION_STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'] as const;
/** How long a course stays open, counted from the approval of the payment. Book PDFs have no end date. */
export const COURSE_ACCESS_YEARS = 1;
/** Admin panel: access that ends within this many days is listed as "ending soon". */
export const ACCESS_ENDING_DAYS = 30;
/** How long the privacy policy lets us keep these (frontend/src/pages/legal/texts). A test compares both. */
export const KEEP_YEARS = { consultations: 3, messages: 1 } as const;
/** Email addresses of deleted accounts end like this. Nothing is ever sent there. */
export const DELETED_EMAIL_DOMAIN = 'deleted.invalid';
/** Admin dashboard: 7 days, 30 days, 13 weeks, 12 calendar months. */
export const KPI_RANGES = ['7d', '30d', '90d', '12m'] as const;
/** Lists the admin can download as a spreadsheet. */
export const EXPORT_KINDS = ['payments', 'orders', 'bookings', 'consultations', 'users'] as const;
export const BOOKING_STATUSES = ['pending', 'confirmed', 'cancelled'] as const;
export const PAYMENT_METHODS = ['upi', 'card', 'netbanking', 'wallet'] as const;
export const MESSAGE_STATUSES = ['new', 'read', 'replied'] as const;
/** Labels of the "Preferred Consultation Time" select on doctor_detail.php. */
export const PREFERRED_TIME_LABELS: Record<(typeof PREFERRED_TIMES)[number], string> = {
  morning: 'Morning (9 AM - 12 PM)',
  afternoon: 'Afternoon (12 PM - 4 PM)',
  evening: 'Evening (4 PM - 8 PM)',
  any: 'Any time',
};
/** Every Indian state and union territory: printed books are delivered across India. */
export const SHIPPING_STATES = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
] as const;
export const PREFERRED_MENTORS = ['swami', 'priya', 'rajan', 'any'] as const;

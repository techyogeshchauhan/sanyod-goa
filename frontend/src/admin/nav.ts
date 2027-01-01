import { CHANNEL_WARN_DAYS } from '@shared/constants';
import type { AnnouncementState, DashboardStats, SectionFigures } from '@shared/types/admin';
import { grouped } from '@/utils/format';
import { money } from './ui';
import { WORK } from './work';

/** What a link hands over to the page it opens (location.state). See useLinked in table.tsx. */
export interface LinkState {
  /** Filter and search text the list starts with. */
  status?: string;
  q?: string;
  /** Opens the "Add …" dialog at once. */
  add?: boolean;
  /** Tab of a page that has two lists (messages, topics). */
  tab?: string;
}

export interface NavItem {
  to: string;
  icon: string;
  label: string;
  /** Things in it that wait for a person. */
  count?: (s: DashboardStats) => number;
  superOnly?: boolean;
  /** Its line under "All sections": live figures, or what it is for. */
  about: (f: SectionFigures) => string;
  /** Button that opens the page with its "Add …" dialog. */
  add?: string;
  /** Other words people search for. */
  words?: string;
}

const list = (...parts: (string | false)[]) => parts.filter(Boolean).join(', ');
const n = (value: number, one: string, many = one) => `${grouped(value)} ${value === 1 ? one : many}`;
const rest = (value: number, one: string, many = one) => value > 0 && n(value, one, many);

const NOTICE: Record<AnnouncementState, string> = {
  off: 'Nothing is shown now',
  scheduled: 'Written, starts later',
  on: 'Shown on every page now',
  ended: 'Its last day is over',
};

const WORK_FIGURES: Record<string, (f: SectionFigures) => string> = {
  '/admin/payments': (f) => `${money(f.payments.received30)} approved in 30 days`,
  '/admin/orders': (f) => `${grouped(f.orders.onTheWay)} on the way, ${grouped(f.orders.delivered)} delivered`,
  '/admin/consultations': (f) => `${grouped(f.consultations.confirmed)} confirmed, ${grouped(f.consultations.total)} in total`,
  '/admin/bookings': (f) => `${grouped(f.bookings.confirmed)} confirmed, ${money(f.bookings.received30)} in 30 days`,
  '/admin/messages': (f) => `${grouped(f.messages.received30)} received in 30 days`,
};
const WORK_WORDS: Record<string, string> = {
  '/admin/payments': 'upi transaction approve reject screenshot money refund',
  '/admin/orders': 'ship courier tracking delivery hard copy parcel',
  '/admin/consultations': 'patient appointment doctor',
  '/admin/bookings': 'programme camp seat guest',
  '/admin/messages': 'contact form guidance mail reply',
};

/** Every page of the panel. The sidebar, "All sections" on the dashboard and the search use this list. */
export const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: 'Daily work',
    items: WORK.map((w) => ({ to: w.to, icon: w.icon, label: w.label, count: w.count, about: WORK_FIGURES[w.to] ?? (() => ''), words: WORK_WORDS[w.to] })),
  },
  {
    section: 'On the website',
    items: [
      {
        to: '/admin/books',
        icon: 'fas fa-book',
        label: 'Books',
        about: ({ books: b }) => list(n(b.published, 'on the site'), rest(b.hidden, 'draft', 'drafts'), rest(b.withoutPdf, 'without a PDF')),
        add: 'Add book',
        words: 'pdf price cover award',
      },
      {
        to: '/admin/courses',
        icon: 'fas fa-play-circle',
        label: 'Courses & Lessons',
        about: ({ courses: c }) => list(n(c.published, 'on the site'), n(c.lessons, 'lesson', 'lessons'), rest(c.withoutLessons, 'without lessons')),
        add: 'Add course',
        words: 'video youtube price',
      },
      {
        to: '/admin/topics',
        icon: 'fas fa-om',
        label: 'Darshan & Health topics',
        about: ({ topics: t }) => list(`${grouped(t.darshan)} Darshan`, `${grouped(t.health)} Health`, rest(t.hidden, 'draft', 'drafts')),
        add: 'Add topic',
        words: 'menu yoga sankhya naturopathy',
      },
      {
        to: '/admin/articles',
        icon: 'fas fa-file-alt',
        label: 'Articles',
        about: ({ articles: a }) => list(n(a.published, 'on the site'), rest(a.hidden, 'draft', 'drafts')),
        add: 'Add article',
        words: 'teaching text audio video',
      },
      {
        to: '/admin/doctors',
        icon: 'fas fa-user-md',
        label: 'Doctors',
        about: ({ doctors: d }) => list(n(d.published, 'on the site'), rest(d.hidden, 'hidden')),
        add: 'Add doctor',
        words: 'fee health specialist',
      },
      {
        to: '/admin/events',
        icon: 'fas fa-calendar-alt',
        label: 'Programmes',
        about: ({ events: e }) => list(n(e.upcoming, 'upcoming'), rest(e.anytime, 'at any time'), rest(e.past, 'over'), rest(e.hidden, 'draft', 'drafts')),
        add: 'Add programme',
        words: 'event camp retreat workshop online joining link',
      },
      {
        to: '/admin/gallery',
        icon: 'fas fa-images',
        label: 'Home page gallery',
        about: ({ gallery: g }) => list(n(g.published, 'photo on the site', 'photos on the site'), rest(g.hidden, 'hidden')),
        add: 'Add photo',
        words: 'image picture slideshow slider homepage',
      },
      {
        to: '/admin/videos',
        icon: 'fas fa-video',
        label: 'Maharaj Ji\'s videos',
        about: ({ videos: v }) =>
          list(
            n(v.published, 'on the site'),
            rest(v.waiting, 'waits for approval', 'wait for approval'),
            (v.daysSinceCheck ?? 0) >= CHANNEL_WARN_DAYS && `not checked for ${v.daysSinceCheck} days`,
          ),
        words: 'youtube channel shorts satsang ring carousel reel',
      },
      {
        to: '/admin/announcement',
        icon: 'fas fa-bullhorn',
        label: 'Announcement',
        about: (f) => NOTICE[f.announcement],
        words: 'notice banner message top holiday offer',
      },
    ],
  },
  {
    section: 'People',
    items: [
      {
        to: '/admin/users',
        icon: 'fas fa-users',
        label: 'Users',
        about: ({ users: u }) => `${grouped(u.total)} registered, ${grouped(u.new30)} new in 30 days`,
        words: 'customer account deactivate student',
      },
      {
        to: '/admin/access',
        icon: 'fas fa-key',
        label: 'Course & PDF access',
        about: ({ access: a }) => list(n(a.active, 'open'), rest(a.endingSoon, 'ends within 30 days', 'end within 30 days')),
        add: 'Grant access',
        words: 'course student expire extend grant gift pdf',
      },
      {
        to: '/admin/newsletter',
        icon: 'fas fa-paper-plane',
        label: 'Newsletter',
        about: ({ newsletter: s }) => `${n(s.active, 'subscriber', 'subscribers')}, ${grouped(s.new30)} new in 30 days`,
        words: 'email export subscriber',
      },
    ],
  },
  {
    section: 'Administration',
    items: [
      {
        to: '/admin/settings',
        icon: 'fas fa-cog',
        label: 'Settings',
        superOnly: true,
        about: () => 'UPI IDs, contact details, opening hours',
        words: 'qr phone address facebook instagram visitors alert',
      },
      { to: '/admin/admins', icon: 'fas fa-user-shield', label: 'Admin Accounts', superOnly: true, about: () => 'Who can use this panel', add: 'Add admin', words: 'role staff' },
      {
        to: '/admin/personal-data',
        icon: 'fas fa-user-slash',
        label: 'Personal data',
        superOnly: true,
        about: () => 'Delete a person\'s data on request, and old records',
        words: 'privacy erase remove account gdpr dpdp delete customer user',
      },
      { to: '/admin/activity', icon: 'fas fa-history', label: 'Activity Log', about: () => 'Who changed what, and when', words: 'audit history' },
    ],
  },
];

export const allowed = (item: NavItem, isSuper: boolean) => isSuper || !item.superOnly;

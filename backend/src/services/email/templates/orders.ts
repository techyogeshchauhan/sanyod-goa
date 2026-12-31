import type { PREFERRED_TIMES } from '../../../shared/constants';
import type { OrderStatus } from '../../../shared/types/catalog';
import type { Lang } from '../../../shared/utils/i18n';
import { formatRupees } from '../../../shared/utils/text';
import type { MailMessage } from '../mailer';
import { emailLayout, escapeHtml, pageUrl } from './layout';
import { emailTexts, type EmailTexts } from './texts';

// Customer emails for purchases, consultations and bookings, in the customer's language (texts.ts).
// Layout and English wording follow the PHP sendOrderNotification() emails (books_details.php).

const LOCALE: Record<Lang, string> = { en: 'en-US', hi: 'hi-IN' };
const fmtDateTime = (d: Date, lang: Lang) =>
  d.toLocaleString(LOCALE[lang], { month: 'long', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const fmtDate = (d: Date, lang: Lang) => d.toLocaleDateString(LOCALE[lang], { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'Asia/Kolkata' });

const box = (color: string, html: string) =>
  `<div style="background: #fff; padding: 20px; border-radius: 5px; margin: 20px 0; border-left: 4px solid ${color};">${html}</div>`;
const notice = (bg: string, border: string, title: string, html: string) =>
  `<div style="background: ${bg}; border: 1px solid ${border}; padding: 15px; border-radius: 5px; margin: 15px 0;"><h4 style="margin-top: 0;">${title}</h4>${html}</div>`;
const row = (k: string, v: string) => `<p style="margin: 4px 0;"><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v)}</p>`;
const bold = (v: string) => `<strong>${escapeHtml(v)}</strong>`;
const list = (tag: 'ul' | 'ol', items: string[]) => `<${tag}>${items.map((i) => `<li>${i}</li>`).join('')}</${tag}>`;
const pageLink = (path: string, label: string, lang: Lang) => `<a href="${pageUrl(path, lang)}">${label}</a>`;

/** Subject, greeting, content and signature: the frame of every email here. */
function email(p: { to: string; name: string; lang: Lang }, subject: string, heading: string, content: string, plain: string[]): MailMessage {
  const t = emailTexts(p.lang);
  const footer = `<p>${t.help(pageLink('/contact', t.helpLink, p.lang))}</p>
<p>${t.regards}<br><strong>${t.team}</strong></p>
<p style="font-size: 12px; color: #999;">${t.automated}</p>`;
  return {
    to: p.to,
    subject,
    html: emailLayout(subject, `<h2 style="margin-top: 0;">${escapeHtml(heading)}</h2><p>${escapeHtml(t.dear(p.name))}</p>${content}${footer}`, p.lang),
    text: [t.dear(p.name), '', ...plain, '', t.team].join('\n'),
  };
}

export type PurchaseKind = keyof EmailTexts['kind'];

/** Every email says to whom, and in which language. */
interface Customer {
  to: string;
  name: string;
  lang: Lang;
}

export function purchaseConfirmationEmail(
  p: Customer & { kind: PurchaseKind; title: string; orderNumber: string; amount: number; transactionId: string; date: Date },
): MailMessage {
  const all = emailTexts(p.lang);
  const { label } = all;
  const t = all.purchase;
  const hardcopy = p.kind === 'book_hardcopy';
  const details = box(
    hardcopy ? '#2196F3' : '#4CAF50',
    `<h3 style="margin-top: 0;">${t.details}</h3>${row(label.orderNumber, p.orderNumber)}${row(p.kind === 'course' ? label.course : label.bookTitle, p.title)}${row(label.purchaseType, all.kind[p.kind])}${row(label.transactionId, p.transactionId)}${row(label.amountPaid, formatRupees(p.amount))}${row(label.orderDate, fmtDateTime(p.date, p.lang))}`,
  );
  const review = hardcopy
    ? notice('#e3f2fd', '#bbdefb', t.noticeTitle, `<p>${t.review.book_hardcopy}</p><p>${t.nextHardcopy}</p>`) +
      notice('#fff8e1', '#ffe082', t.shippingTitle, `${list('ul', t.shipping)}<p>${t.freeShipping}</p>`) +
      `<p>${t.track(pageLink('/my-orders', all.myOrders, p.lang))}</p>`
    : notice('#fff3cd', '#ffeaa7', t.noticeTitle, `<p>${t.review[p.kind]}</p><p>${t.next}</p>`) +
      (p.kind === 'book_pdf'
        ? `<h3>${t.pdfTitle}</h3>${list('ol', t.pdfSteps(pageLink('/my-books', all.myBooks, p.lang)))}`
        : `<p>${t.courseNext(pageLink('/my-courses', all.myCourses, p.lang))}</p>`);
  return email(p, t.subject(p.title), t.heading[p.kind], `<p>${t.thanks[p.kind](bold(p.title))}</p>${details}${review}`, [
    t.plainThanks,
    '',
    `${label.orderNumber}: ${p.orderNumber}`,
    `${p.kind === 'course' ? label.course : label.book}: ${p.title}`,
    `${label.purchaseType}: ${all.kind[p.kind]}`,
    `${label.amount}: ${formatRupees(p.amount)}`,
    `${label.transactionId}: ${p.transactionId}`,
    '',
    hardcopy ? t.plainHardcopy : t.plainOnline,
  ]);
}

export function paymentApprovedEmail(p: Customer & { kind: PurchaseKind; title: string; orderNumber: string; accessUntil?: Date | null }): MailMessage {
  const all = emailTexts(p.lang);
  const t = all.approved;
  const title = p.title || all.yourItem;
  const until = p.kind === 'course' && p.accessUntil ? fmtDate(p.accessUntil, p.lang) : '';
  const link = p.kind === 'course' ? pageLink('/my-courses', all.myCourses, p.lang) : pageLink('/my-books', all.myBooks, p.lang);
  const what = `${t[p.kind](bold(title), link)}${until ? ` ${t.until(bold(until))}` : ''}`;
  return email(p, t.subject(title), t.heading, box('#4CAF50', `${row(all.label.orderNumber, p.orderNumber)}<p>${what}</p>`), [
    `${t.plain(title, p.orderNumber)}${until ? ` ${t.plainUntil(until)}` : ''}`,
  ]);
}

export function paymentRejectedEmail(p: Customer & { title: string; orderNumber: string; reason?: string }): MailMessage {
  const all = emailTexts(p.lang);
  const t = all.rejected;
  const title = p.title || all.yourItem;
  const reason = p.reason ? row(all.label.reason, p.reason) : '';
  return email(p, t.subject(title), t.heading, box('#e74c3c', `${row(all.label.orderNumber, p.orderNumber)}${reason}<p>${t.text}</p>`), [
    t.plain(title, p.orderNumber),
    ...(p.reason ? [`${all.label.reason}: ${p.reason}`] : []),
  ]);
}

export function orderStatusEmail(
  p: Customer & { title: string; orderNumber: string; status: OrderStatus; courier?: string | null; trackingNumber?: string | null },
): MailMessage {
  const all = emailTexts(p.lang);
  const { label } = all;
  const t = all.order;
  const title = p.title || all.yourItem;
  const status = t.status[p.status];
  const tracking = [p.courier ? row(label.courier, p.courier) : '', p.trackingNumber ? row(label.trackingNumber, p.trackingNumber) : ''].join('');
  return email(
    p,
    t.subject(status, p.orderNumber),
    t.heading(status),
    `${box('#2196F3', `${row(label.orderNumber, p.orderNumber)}${row(label.book, title)}${row(label.status, status)}${tracking}`)}<p>${t.track(pageLink('/my-orders', all.myOrders, p.lang))}</p>`,
    [t.plain(p.orderNumber, title, status), ...(p.trackingNumber ? [`${t.plainTracking}: ${p.courier ?? ''} ${p.trackingNumber}`] : [])],
  );
}

export function consultationReceivedEmail(p: Customer & { doctorName: string; date: string; time: (typeof PREFERRED_TIMES)[number] }): MailMessage {
  const all = emailTexts(p.lang);
  const { label } = all;
  const t = all.consultation;
  const doctor = all.doctorName(p.doctorName);
  const time = all.times[p.time];
  return email(
    p,
    t.receivedSubject(doctor),
    t.receivedHeading,
    `${box('#00b894', `${row(label.doctor, doctor)}${row(label.preferredDate, p.date)}${row(label.preferredTime, time)}`)}<p>${t.received}</p>`,
    [`${t.plainReceived(doctor, p.date, time)} ${t.received}`],
  );
}

export function consultationStatusEmail(p: Customer & { doctorName: string; status: keyof EmailTexts['consultation']['status'] }): MailMessage {
  const all = emailTexts(p.lang);
  const t = all.consultation;
  const doctor = all.doctorName(p.doctorName);
  const status = t.status[p.status];
  return email(p, t.statusSubject(status, doctor), t.statusHeading(status), box('#00b894', `${row(all.label.doctor, doctor)}${row(all.label.status, status)}`), [
    t.plainStatus(doctor, status),
  ]);
}

export function eventBookingEmail(
  p: Customer & {
    eventTitle: string;
    dateText: string;
    timeText: string;
    location: string;
    amount: number;
    /** Empty for a free programme. */
    transactionId: string;
    /** Private joining link; only put into the confirmation. */
    joinUrl: string;
    status: 'pending' | 'confirmed' | 'cancelled';
  },
): MailMessage {
  const all = emailTexts(p.lang);
  const { label } = all;
  const t = all.booking;
  const icon = { pending: '🧘 ', confirmed: '✅ ', cancelled: '' }[p.status];
  const message = p.status === 'confirmed' ? (p.transactionId ? t.confirmedPaid : t.confirmedFree) : t[p.status];
  const amount = p.transactionId ? formatRupees(p.amount) : all.free;
  const link = p.status === 'confirmed' ? p.joinUrl : '';
  const join = link ? notice('#e8f5e9', '#c8e6c9', t.join, `<p><a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p><p>${t.joinPrivate}</p>`) : '';
  return email(
    p,
    `${t.subject[p.status]} - ${p.eventTitle}`,
    icon + t.subject[p.status],
    `${box('#4B0082', `${row(label.event, p.eventTitle)}${row(label.date, p.dateText)}${row(label.time, p.timeText)}${row(label.location, p.location)}${row(label.amount, amount)}${p.transactionId ? row(label.transactionId, p.transactionId) : ''}`)}<p>${message}</p>${join}`,
    [
      message,
      '',
      `${label.event}: ${p.eventTitle}`,
      `${label.date}: ${p.dateText} ${p.timeText}`,
      `${label.location}: ${p.location}`,
      `${label.amount}: ${amount}`,
      ...(p.transactionId ? [`${label.transactionId}: ${p.transactionId}`] : []),
      ...(link ? [`${t.plainJoin}: ${link}`] : []),
    ],
  );
}

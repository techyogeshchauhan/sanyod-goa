import type { SettingsAttrs } from '../models/Settings';
import type { PayTo } from '../shared/utils/upi';
import { publicUrl } from './storage';

/**
 * The only place that decides which UPI ID a purchase is paid to.
 *
 * - Course or programme: its own UPI ID, else the site default.
 * - Books: one UPI ID for the PDF and the hard copy.
 *
 * A QR picture is only used together with the UPI ID it was uploaded for. Showing the shared
 * picture next to a programme's own ID would send everyone who scans it to the wrong account.
 */
type PaySettings = Readonly<Pick<SettingsAttrs, 'upiIdDefault' | 'defaultUpiSaved' | 'upiIdBooks' | 'upiIdPdf' | 'upiIdHardcopy' | 'qrImageBooks' | 'qrImageCourses'>>;

const text = (v: string | null | undefined) => v?.trim() ?? '';
/**
 * The old site's course QR is not a payment code: it holds a qrfy.io web link that no longer exists
 * (docs/14 D-30). It is treated as "no picture", so the page draws a working code instead.
 */
const DEAD_QR = '/images/Qr.png';
/** Web address of a saved QR picture, or null when there is none that can be used. */
export const qrUrl = (key: string | null | undefined): string | null => (text(key) === DEAD_QR ? null : publicUrl(text(key)));

const payTo = (upiId: string | null | undefined, qr: string | null | undefined): PayTo => ({ upiId: text(upiId), qrImage: qrUrl(qr) });

/**
 * Until a super admin saves the shared books UPI ID, books and programmes keep the IDs and the
 * picture they had before, so installing this version never redirects money by itself.
 */
const sharedBooksIdSaved = (s: PaySettings) => Boolean(text(s.upiIdBooks));

export function payToForBook(format: 'pdf' | 'hardcopy', s: PaySettings): PayTo {
  if (sharedBooksIdSaved(s)) return payTo(s.upiIdBooks, s.qrImageBooks);
  return payTo(format === 'pdf' ? s.upiIdPdf : s.upiIdHardcopy, s.qrImageBooks);
}

interface OwnPayment {
  upiId?: string | null;
  qrImage?: string | null;
}

export function payToForCourse(course: OwnPayment, s: PaySettings): PayTo {
  return text(course.upiId) ? payTo(course.upiId, course.qrImage) : payTo(s.upiIdDefault, s.qrImageCourses);
}

export function payToForEvent(event: OwnPayment, s: PaySettings): PayTo {
  if (text(event.upiId)) return payTo(event.upiId, event.qrImage);
  const oldPicture = !sharedBooksIdSaved(s) && !s.defaultUpiSaved;
  return payTo(s.upiIdDefault, oldPicture ? s.qrImageBooks : s.qrImageCourses);
}

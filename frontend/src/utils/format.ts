import { LANG } from '@/i18n/lang';

// Display helpers shared by the commerce pages (money arrives in paise).

/** "₹499.00" (as the live course/event cards) or, with decimals=false, "₹300". */
export function rupees(paise: number | null | undefined, decimals = true): string {
  if (paise == null) return '—';
  const r = paise / 100;
  return `₹${decimals ? r.toFixed(2) : Number.isInteger(r) ? String(r) : r.toFixed(2)}`;
}

/** "₹2,999.00" with Indian digit grouping (programes.php price tags). */
export function rupeesGrouped(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** "12,34,567": Indian digit grouping. */
export const grouped = (n: number): string => n.toLocaleString('en-IN');

/** "December 31, 2026", or "31 दिसंबर 2026" on the Hindi site. */
export function longDate(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString(LANG === 'hi' ? 'hi-IN' : 'en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** "10:00" from seconds; nothing when the length is not known. */
export function duration(sec: number | null | undefined): string {
  if (!sec) return '';
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export function fileSize(bytes: number | null | undefined): string {
  if (!bytes) return '—';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** The 10 digits of an Indian mobile number as it is typed or pasted ("+91 98765 43210", "098765 43210"). */
export function mobileDigits(text: string): string {
  const digits = text.replace(/\D/g, '');
  return (digits.length > 10 ? digits.replace(/^(?:91|0)/, '') : digits).slice(0, 10);
}

/** Text with line breaks preserved, like PHP nl2br(htmlspecialchars()). */
export function nl2lines(text: string): string[] {
  return text.replace(/\r\n/g, '\n').split('\n');
}

export const PAYMENT_STATUS_LABEL = { pending: 'Pending Approval', approved: 'Approved', rejected: 'Rejected' } as const;
export const ORDER_STATUS_LABEL = {
  pending: 'Order Placed',
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
} as const;

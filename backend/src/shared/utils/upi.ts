/** A UPI ID (VPA) such as "name@bank" or "shop.name-1@okaxis". */
export const UPI_ID_PATTERN = /^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9]{1,63}$/;

/** Payee name shown by the customer's UPI app before they pay. */
export const UPI_PAYEE_NAME = 'SANYOD';

/**
 * Where one purchase is paid. `qrImage` is a picture uploaded for exactly this UPI ID; when it is
 * null the page draws a QR code from the ID, so the code and the ID can never disagree.
 */
export interface PayTo {
  upiId: string;
  qrImage: string | null;
}

export const canPay = (to: PayTo | null | undefined): boolean => Boolean(to && (to.upiId || to.qrImage));

/** UPI payment link, for QR codes and for opening a UPI app on a phone. Amount in paise. */
export function upiLink(upiId: string, amount: number, note: string): string {
  const safeNote = note.replace(/[^A-Za-z0-9 -]/g, '').trim().slice(0, 40);
  const params = [`pn=${encodeURIComponent(UPI_PAYEE_NAME)}`, `am=${(amount / 100).toFixed(2)}`, 'cu=INR'];
  if (safeNote) params.push(`tn=${encodeURIComponent(safeNote)}`);
  // "@" stays as it is: several UPI apps don't decode %40 in the payee address.
  return `upi://pay?pa=${upiId}&${params.join('&')}`;
}

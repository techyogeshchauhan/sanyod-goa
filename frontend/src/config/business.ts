import type { Lang } from '@shared/utils/i18n';

/**
 * Who runs the website, for the terms, the privacy policy and the refund policy (pages/legal/texts).
 * The law asks for the legal name, the address and a named grievance officer. While a value is empty,
 * the pages show a mark in its place and a note that they are drafts.
 */
export const BUSINESS: Record<BusinessKey, string | Record<Lang, string>> = {
  legalName: '',
  /** Full postal address. */
  address: '',
  /** Person who answers complaints and questions about personal data. */
  officerName: '',
  email: 'sanyod@sanyod.in',
  phone: '+91 80776 41645',
  /** Day the texts were approved, "2027-01-31". */
  effectiveDate: '',
};

export type BusinessKey = 'legalName' | 'address' | 'officerName' | 'email' | 'phone' | 'effectiveDate';

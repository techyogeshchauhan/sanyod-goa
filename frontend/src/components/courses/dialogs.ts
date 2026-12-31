import Swal from 'sweetalert2';
import i18n from '@/i18n';

// SweetAlert2 dialogs of the course pages (courses.php / course_details.php).

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const list = (lines: string[]) =>
  `<ul class="check-list small text-start mb-0">${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;

/** Resolves true when the visitor chooses to log in. */
export async function loginRequired(): Promise<boolean> {
  const t = i18n.getFixedT(null, 'courses');
  const result = await Swal.fire({
    icon: 'warning',
    title: t('dialog.loginTitle'),
    text: t('dialog.loginText'),
    confirmButtonText: t('dialog.loginNow'),
    showCancelButton: true,
    cancelButtonText: t('dialog.cancel'),
  });
  return result.isConfirmed;
}

/** Locked lesson. Resolves true when the visitor wants to buy the course. */
export async function purchaseRequired(priceText: string, lessons: number): Promise<boolean> {
  const t = i18n.getFixedT(null, 'courses');
  const result = await Swal.fire({
    icon: 'warning',
    title: t('dialog.lockedTitle'),
    html: `<p>${esc(t('dialog.lockedText'))}</p>${list([t('dialog.all', { count: lessons }), t('access'), t('dialog.afterApproval'), t('dialog.only', { price: priceText })])}`,
    confirmButtonText: t('dialog.purchase'),
    showCancelButton: true,
    cancelButtonText: t('dialog.notNow'),
    confirmButtonColor: '#28a745',
  });
  return result.isConfirmed;
}

/** "Buy Now" confirmation on the course page. */
export async function confirmPurchase(title: string, priceText: string, lessons: number, hasCertificate: boolean): Promise<boolean> {
  const t = i18n.getFixedT(null, 'courses');
  const result = await Swal.fire({
    title: t('dialog.confirmTitle'),
    html: `<h4>${esc(title)}</h4><p>${esc(t('dialog.confirmText', { price: priceText }))}</p>${list([t('dialog.all', { count: lessons }), t('access'), ...(hasCertificate ? [t('getCertificate')] : [])])}`,
    icon: 'question',
    showCancelButton: true,
    confirmButtonText: t('dialog.proceed'),
    cancelButtonText: t('dialog.cancel'),
    confirmButtonColor: '#28a745',
  });
  return result.isConfirmed;
}

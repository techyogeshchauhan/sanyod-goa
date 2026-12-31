import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Helmet } from 'react-helmet-async';
import Swal from 'sweetalert2';
import { ApiError } from '@/api/client';

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="admin-page-title">
      <Helmet>
        <title>{`${title} | SANYOD admin`}</title>
      </Helmet>
      <h1>{title}</h1>
      {children && <div className="page-actions">{children}</div>}
    </div>
  );
}

/** ₹1,29,900 or ₹99.50 (Indian digit grouping, paise only when there are any). */
export function money(paise: number | null | undefined): string {
  if (paise == null) return '—';
  return `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
}

/**
 * wait = someone in the office has to act (the only use of saffron in the panel),
 * move = under way, good = done, stop = refused, idle = nothing to do.
 */
export type Tone = 'wait' | 'move' | 'good' | 'stop' | 'idle';

const TONE: Record<string, Tone> = {
  pending: 'wait',
  processing: 'wait',
  new: 'wait',
  shipped: 'move',
  approved: 'good',
  delivered: 'good',
  confirmed: 'good',
  completed: 'good',
  replied: 'good',
  active: 'good',
  published: 'good',
  rejected: 'stop',
};

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function StatusBadge({ status, tone }: { status: string; tone?: Tone }) {
  return <span className={`status status-${tone ?? TONE[status] ?? 'idle'}`}>{capitalize(status)}</span>;
}

export function Loading() {
  return (
    <div className="text-center py-5">
      <div className="spinner-border" role="status">
        <span className="visually-hidden">Loading...</span>
      </div>
    </div>
  );
}

export function DeleteButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button type="button" className="btn btn-sm btn-icon is-danger" onClick={onClick} title="Delete" aria-label={`Delete ${name}`}>
      <i className="fas fa-trash" aria-hidden="true"></i>
    </button>
  );
}

export function ViewButton({ name, href }: { name: string; href: string }) {
  return (
    <a className="btn btn-sm btn-icon" href={href} target="_blank" rel="noopener" title="View on the site" aria-label={`View ${name} on the site`}>
      <i className="fas fa-external-link-alt" aria-hidden="true"></i>
    </a>
  );
}

/** A failed load: the reason and a Retry button (instead of an empty table or an endless spinner). */
export function QueryError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="alert alert-danger d-flex justify-content-between align-items-center gap-2 flex-wrap" role="alert">
      <span>{errorMessage(error)}</span>
      {onRetry && (
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

/** Label / value pairs of one record. Rows without a value are left out. */
export function Facts({ items }: { items: [label: string, value: ReactNode][] }) {
  return (
    <dl className="facts">
      {items
        .filter(([, value]) => value != null && value !== false && value !== '')
        .map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
    </dl>
  );
}

/** A transaction ID in groups of four, easier to compare with a bank statement. Copies as one piece. */
export function TransactionId({ value }: { value: string }) {
  const groups = /^\d+$/.test(value) ? (value.match(/.{1,4}/g) ?? [value]) : [value];
  return (
    <span className="txn">
      {groups.map((g, i) => (
        <span key={i}>{g}</span>
      ))}
    </span>
  );
}

export const errorMessage = (err: unknown) => (err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');

// titleText, not title: SweetAlert2 writes `title` as HTML, and messages can contain text typed by customers.
export function toast(message: string, icon: 'success' | 'error' = 'success') {
  void Swal.fire({ toast: true, position: 'top-end', icon, titleText: message, showConfirmButton: false, timer: 2500, timerProgressBar: true });
}

interface DialogOptions {
  titleText: string;
  text?: string;
  confirmButtonText: string;
  /** Asks for a line of text; the answer is the result's `value`. */
  input?: 'text';
  inputLabel?: string;
  inputPlaceholder?: string;
}

/** SweetAlert dialog with the panel's own buttons. Plain text only: it has no `title` or `html` option (see toast). */
export const dialog = (options: DialogOptions, danger = false) =>
  Swal.fire({
    showCancelButton: true,
    reverseButtons: true,
    buttonsStyling: false,
    customClass: { confirmButton: `btn ${danger ? 'btn-danger' : 'btn-admin'}`, cancelButton: 'btn btn-secondary', input: 'form-control' },
    ...options,
  });

export async function confirmAction(title: string, text: string, confirmText = 'Yes', danger = false): Promise<boolean> {
  return (await dialog({ titleText: title, text, confirmButtonText: confirmText }, danger)).isConfirmed;
}

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)';

/** Simple controlled modal (React-rendered, no Bootstrap JS). */
export function AdminModal({
  title,
  onClose,
  children,
  footer,
  size = 'lg',
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'lg' | 'xl';
}) {
  const titleId = useId();
  const root = useRef<HTMLDivElement>(null);

  // Focus moves into the dialog, and back to the button that opened it.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    root.current?.focus();
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
      opener?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A confirmation on top handles its own keys.
      if ((e.target as Element | null)?.closest?.('.swal2-container')) return;
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Tab' || !root.current) return;
      const items = [...root.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = items[0];
      const last = items[items.length - 1];
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === root.current)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && at === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal d-block" ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className={`modal-dialog modal-${size} modal-dialog-scrollable modal-fullscreen-sm-down`}>
        <div className="modal-content">
          <div className="modal-header">
            <h2 className="modal-title" id={titleId}>
              {title}
            </h2>
            <button type="button" className="btn-close" aria-label="Close" onClick={onClose}></button>
          </div>
          <div className="modal-body">{children}</div>
          {footer && <div className="modal-footer">{footer}</div>}
        </div>
      </div>
    </div>
  );
}

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ITEM_TYPES, PAYMENT_STATUSES } from '@shared/constants';
import type { AdminPayment } from '@shared/types/admin';
import { dateTime } from '@/utils/format';
import { adminApi } from '../api';
import { DownloadList } from '../DownloadList';
import { age, isLate, KeyFigures } from '../KeyFigures';
import { FilterSelect, ListPanel, SearchBox, StatusFilter, useAdminList, useLinked, type Column } from '../table';
import { AdminModal, dialog, errorMessage, Facts, money, PageTitle, StatusBadge, toast, TransactionId } from '../ui';

const TYPE = { book_pdf: 'Book (PDF)', book_hardcopy: 'Book (hard copy)', course: 'Course' } as const;
const METHOD = { upi: 'UPI', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet' } as const;

/** Payment review queue: check the screenshot, then approve (unlocks access) or reject. */
export default function PaymentsPage() {
  const [itemType, setItemType] = useState('');
  const [params, setParams] = useSearchParams();
  // Default to the pending queue (from the first request); ?open=<id> (dashboard, user page) opens one payment.
  // A link with a search text looks in all payments.
  const linked = useLinked();
  const [initialStatus] = useState(() => (params.get('open') || linked.q ? '' : 'pending'));
  const list = useAdminList<AdminPayment>('payments', '/payments', { itemType: itemType || undefined }, 25, initialStatus);
  const [open, setOpen] = useState<AdminPayment | null>(null);

  useEffect(() => {
    const id = params.get('open');
    if (!id) return;
    adminApi
      .get<AdminPayment>(`/payments/${id}`)
      .then(setOpen)
      .catch((err) => toast(errorMessage(err), 'error'))
      .finally(() => setParams({}, { replace: true }));
  }, [params, setParams]);

  const columns: Column<AdminPayment>[] = [
    {
      head: 'Order',
      kind: 'lead',
      cell: (p) => (
        <>
          <strong>{p.orderNumber}</strong>
          <small>{dateTime(p.createdAt)}</small>
        </>
      ),
    },
    {
      head: 'Customer',
      cell: (p) => (
        <>
          {p.user ? <Link to={`/admin/users/${p.user.id}`}>{p.user.name}</Link> : '—'}
          <small>{p.user?.email}</small>
        </>
      ),
    },
    {
      head: 'Item',
      cell: (p) => (
        <>
          {p.itemTitle}
          <small>
            {TYPE[p.itemType]}
            {p.itemType === 'course' && `, ${METHOD[p.paymentMethod]}`}
          </small>
        </>
      ),
    },
    { head: 'Amount', kind: 'num', cell: (p) => money(p.amount) },
    {
      head: 'Transaction ID',
      cell: (p) => (
        <>
          <TransactionId value={p.upiTransactionId} />
          {p.paidToUpiId && <small>to {p.paidToUpiId}</small>}
        </>
      ),
    },
    { head: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
    {
      head: 'Actions',
      kind: 'actions',
      cell: (p) => (
        <button className={`btn btn-sm ${p.status === 'pending' ? 'btn-admin' : 'btn-row'}`} onClick={() => setOpen(p)}>
          {p.status === 'pending' ? 'Review' : 'View'}
        </button>
      ),
    },
  ];

  return (
    <>
      <PageTitle title="Payments">
        <DownloadList kind="payments" list={list} filters={{ itemType: itemType || undefined }} />
      </PageTitle>
      <KeyFigures
        of={({ payments: p }) => [
          { label: 'to review', value: p.waiting, wait: p.waiting > 0, status: 'pending' },
          ...(p.oldestWaiting ? [{ label: 'the oldest is waiting', value: age(p.oldestWaiting), bad: isLate(p.oldestWaiting, 2) }] : []),
          { label: `received in 30 days, from ${p.approved30} payments`, value: money(p.received30), status: 'approved' },
          { label: 'rejected in 30 days', value: p.rejected30, status: 'rejected' },
        ]}
        list={list}
      />
      <ListPanel list={list} columns={columns} empty={list.status === 'pending' && !list.q ? 'No payments are waiting for review.' : 'No payments found.'}>
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Order, transaction ID, name or title" />
        <StatusFilter value={list.status} onChange={list.setStatus} options={PAYMENT_STATUSES} />
        <FilterSelect
          value={itemType}
          onChange={(v) => {
            setItemType(v);
            list.setPage(1);
          }}
          options={ITEM_TYPES.map((t) => ({ value: t, label: TYPE[t] }))}
          all="All items"
        />
      </ListPanel>
      {open && <PaymentReview payment={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function PaymentReview({ payment, onClose }: { payment: AdminPayment; onClose: () => void }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const shot = adminApi.fileUrl(`/payments/${payment.id}/screenshot`);
  const hasShot = !payment.upiTransactionId.startsWith('MANUAL-') && !imgFailed;
  const a = payment.shippingAddress;

  async function done(message: string) {
    toast(message);
    await qc.invalidateQueries({ queryKey: ['admin'] });
    onClose();
  }

  async function approve() {
    const r = await dialog({
      titleText: 'Approve this payment?',
      text: `${money(payment.amount)} for order ${payment.orderNumber}. The customer gets access${payment.itemType === 'book_hardcopy' ? ', the order moves to processing' : ''} and is emailed.`,
      confirmButtonText: 'Approve',
    });
    if (!r.isConfirmed) return;
    setBusy(true);
    try {
      await adminApi.post(`/payments/${payment.id}/approve`);
      await done('Payment approved');
    } catch (err) {
      toast(errorMessage(err), 'error');
      setBusy(false);
    }
  }

  async function reject() {
    const wasApproved = payment.status === 'approved';
    const r = await dialog(
      {
        titleText: wasApproved ? 'Reject an approved payment?' : 'Reject this payment?',
        text: wasApproved
          ? `The customer loses access to this item, unless another approved purchase also covers it${payment.itemType === 'book_hardcopy' ? ', and the hard-copy order is cancelled' : ''}.`
          : undefined,
        input: 'text',
        inputLabel: 'Reason (sent to the customer)',
        inputPlaceholder: 'e.g. Amount not received / transaction ID not found',
        confirmButtonText: 'Reject',
      },
      true,
    );
    if (!r.isConfirmed) return;
    setBusy(true);
    try {
      await adminApi.post(`/payments/${payment.id}/reject`, { reason: (r.value as string) || undefined });
      await done('Payment rejected');
    } catch (err) {
      toast(errorMessage(err), 'error');
      setBusy(false);
    }
  }

  async function copyId() {
    try {
      await navigator.clipboard.writeText(payment.upiTransactionId);
      toast('Transaction ID copied');
    } catch {
      toast('Could not copy. Select the ID and copy it by hand.', 'error');
    }
  }

  return (
    <AdminModal
      size="xl"
      title={
        <>
          Payment {payment.orderNumber} <StatusBadge status={payment.status} />
        </>
      }
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-secondary me-auto" onClick={onClose}>
            Close
          </button>
          {payment.status !== 'rejected' && (
            <button className="btn btn-outline-danger" disabled={busy} onClick={reject}>
              Reject
            </button>
          )}
          {payment.status !== 'approved' && (
            <button className="btn btn-success" disabled={busy} onClick={approve}>
              Approve
            </button>
          )}
        </>
      }
    >
      <div className="review">
        <div className="review-shot">
          {hasShot ? (
            <a href={shot} target="_blank" rel="noopener" title="Open full size">
              <img src={shot} alt="Payment screenshot" onError={() => setImgFailed(true)} />
            </a>
          ) : (
            <p>No screenshot. Access was granted by hand, or the file is missing.</p>
          )}
        </div>
        <div>
          <section className="review-match">
            {payment.status === 'pending' && <p>Check that both match the screenshot and your bank statement.</p>}
            <dl>
              <div>
                <dt>Amount</dt>
                <dd>{money(payment.amount)}</dd>
              </div>
              <div>
                <dt>Transaction ID</dt>
                <dd>
                  <TransactionId value={payment.upiTransactionId} />
                  <button type="button" className="btn btn-sm btn-row" onClick={copyId}>
                    Copy
                  </button>
                </dd>
              </div>
            </dl>
          </section>
          <Facts
            items={[
              [
                'Customer',
                payment.user && (
                  <>
                    {payment.user.name}
                    <small>{payment.user.email}</small>
                  </>
                ),
              ],
              [
                'Item',
                <>
                  {payment.itemTitle}
                  <small>{TYPE[payment.itemType]}</small>
                </>,
              ],
              ['Method', METHOD[payment.paymentMethod]],
              ['Paid to', payment.paidToUpiId],
              ['Submitted', dateTime(payment.createdAt)],
              ['Reviewed', payment.reviewedAt && `${dateTime(payment.reviewedAt)}${payment.reviewedBy ? ` by ${payment.reviewedBy}` : ''}`],
              ['Reason', payment.rejectionReason],
              [
                'Ship to',
                a && (
                  <>
                    {a.fullName}, {a.phone}
                    <small>
                      {a.address}, {a.city}, {a.state} {a.pincode}
                      {a.landmark && ` (landmark: ${a.landmark})`}
                    </small>
                  </>
                ),
              ],
            ]}
          />
        </div>
      </div>
    </AdminModal>
  );
}

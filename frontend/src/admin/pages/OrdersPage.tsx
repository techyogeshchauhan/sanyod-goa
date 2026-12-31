import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ORDER_STATUSES } from '@shared/constants';
import type { AdminOrder } from '@shared/types/admin';
import type { OrderStatus } from '@shared/types/catalog';
import { dateTime } from '@/utils/format';
import { adminApi } from '../api';
import { DownloadList } from '../DownloadList';
import { Check, Field, FormActions } from '../form';
import { age, isLate, KeyFigures } from '../KeyFigures';
import { ListPanel, SearchBox, StatusFilter, useAdminList, useLinkedStatus, type Column } from '../table';
import { AdminModal, capitalize, errorMessage, Facts, money, PageTitle, StatusBadge, toast } from '../ui';

/** These need an approved payment (the API refuses them otherwise). */
const NEEDS_PAYMENT: OrderStatus[] = ['processing', 'shipped', 'delivered'];

/** A pending order waits for its payment, which is reviewed in Payments: nothing to do for it here. */
const OrderStatusBadge = ({ status }: { status: OrderStatus }) => <StatusBadge status={status} tone={status === 'pending' ? 'idle' : undefined} />;

/** Hard copy orders: shipping progress, courier and tracking number. */
export default function OrdersPage() {
  const list = useAdminList<AdminOrder>('orders', '/orders', {}, 25, useLinkedStatus(ORDER_STATUSES));
  const [open, setOpen] = useState<AdminOrder | null>(null);

  const columns: Column<AdminOrder>[] = [
    {
      head: 'Order',
      kind: 'lead',
      cell: (o) => (
        <>
          <strong>{o.orderNumber}</strong>
          <small>{dateTime(o.createdAt)}</small>
        </>
      ),
    },
    {
      head: 'Customer',
      cell: (o) => (
        <>
          {o.user?.name ?? '—'}
          <small>{o.user?.email}</small>
        </>
      ),
    },
    {
      head: 'Book',
      cell: (o) => (
        <>
          {o.bookTitle}
          <small>{money(o.amount)}</small>
        </>
      ),
    },
    {
      head: 'Ship to',
      cell: ({ shippingAddress: a }) => (
        <>
          {a.fullName}, {a.city} ({a.pincode})<small>{a.phone}</small>
        </>
      ),
    },
    { head: 'Payment', cell: (o) => o.paymentStatus && <StatusBadge status={o.paymentStatus} /> },
    {
      head: 'Order status',
      cell: (o) => (
        <>
          <OrderStatusBadge status={o.status} />
          {o.trackingNumber && <small>{o.trackingNumber}</small>}
        </>
      ),
    },
    {
      head: 'Actions',
      kind: 'actions',
      cell: (o) => (
        <button className={`btn btn-sm ${o.status === 'processing' ? 'btn-admin' : 'btn-row'}`} onClick={() => setOpen(o)}>
          Update
        </button>
      ),
    },
  ];

  return (
    <>
      <PageTitle title="Book Orders (Hard Copies)">
        <DownloadList kind="orders" list={list} />
      </PageTitle>
      <KeyFigures
        of={({ orders: o }) => [
          { label: 'to ship', value: o.toShip, wait: o.toShip > 0, status: 'processing' },
          ...(o.oldestToShip ? [{ label: 'since the oldest was ordered', value: age(o.oldestToShip), bad: isLate(o.oldestToShip, 7) }] : []),
          { label: 'on the way', value: o.onTheWay, status: 'shipped' },
          { label: 'delivered', value: o.delivered, status: 'delivered' },
        ]}
        list={list}
      />
      <ListPanel list={list} columns={columns} empty="No orders found.">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Order, name, phone or tracking" />
        <StatusFilter value={list.status} onChange={list.setStatus} options={ORDER_STATUSES} />
      </ListPanel>
      {open && <OrderModal order={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function OrderModal({ order, onClose }: { order: AdminOrder; onClose: () => void }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [courier, setCourier] = useState(order.courier ?? '');
  const [tracking, setTracking] = useState(order.trackingNumber ?? '');
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const a = order.shippingAddress;
  const paid = order.paymentStatus === 'approved';

  async function save() {
    setBusy(true);
    try {
      await adminApi.patch(`/orders/${order.id}`, { status, courier, trackingNumber: tracking, notify });
      toast('Order updated');
      await qc.invalidateQueries({ queryKey: ['admin'] });
      onClose();
    } catch (err) {
      toast(errorMessage(err), 'error');
      setBusy(false);
    }
  }

  return (
    <AdminModal title={`Order ${order.orderNumber}`} onClose={onClose} footer={<FormActions save="Save order" busy={busy} onCancel={onClose} onSave={save} />}>
      {!paid && (
        <div className="alert alert-warning">
          {order.paymentStatus ? `The payment for this order is ${order.paymentStatus}.` : 'This order has no payment record.'} Approve the payment in
          Payments before processing or shipping it.
        </div>
      )}
      <div className="row g-4">
        <div className="col-md-6">
          <address className="parcel-label">
            <strong>{a.fullName}</strong>
            <span>{a.address}</span>
            {a.landmark && <span>Landmark: {a.landmark}</span>}
            <span>
              {a.city}, {a.state} {a.pincode}
            </span>
            <span>{a.phone}</span>
          </address>
          <Facts
            items={[
              ['Book', order.bookTitle],
              ['Paid', money(order.amount)],
            ]}
          />
        </div>
        <div className="col-md-6 d-grid gap-3 align-content-start">
          <Field label="Status">
            <select className="form-select" value={status} onChange={(e) => setStatus(e.target.value as OrderStatus)}>
              {ORDER_STATUSES.map((s) => (
                <option key={s} value={s} disabled={!paid && s !== order.status && NEEDS_PAYMENT.includes(s)}>
                  {capitalize(s)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Courier">
            <input className="form-control" value={courier} onChange={(e) => setCourier(e.target.value)} placeholder="e.g. India Post, Delhivery" />
          </Field>
          <Field label="Tracking number">
            <input className="form-control" value={tracking} onChange={(e) => setTracking(e.target.value)} />
          </Field>
          <Check
            label="Email the customer when the status changes to shipped, delivered or cancelled"
            checked={notify}
            onChange={(e) => setNotify(e.target.checked)}
          />
        </div>
      </div>
      {order.statusHistory.length > 0 && (
        <ol className="history" aria-label="History">
          {order.statusHistory.map((h, i) => (
            <li key={i}>
              <strong>{capitalize(h.status)}</strong>
              {dateTime(h.at)}
            </li>
          ))}
        </ol>
      )}
    </AdminModal>
  );
}

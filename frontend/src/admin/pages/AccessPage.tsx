import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { AdminAccess } from '@shared/types/admin';
import { courseAccessEnd, indiaDay } from '@shared/utils/dates';
import { shortDate } from '@/utils/format';
import { GiveAccess, useRemoveAccess } from '../access';
import { adminApi } from '../api';
import { Check, Field, fieldErrors, FormActions } from '../form';
import { KeyFigures } from '../KeyFigures';
import { FilterSelect, ListPanel, SearchBox, StatusFilter, useAdminList, useEditing, useLinkedStatus, type Column } from '../table';
import { AdminModal, errorMessage, PageTitle, StatusBadge, toast } from '../ui';

const STATUS = [
  { value: 'active', label: 'Open' },
  { value: 'ending', label: 'Ends within 30 days' },
  { value: 'ended', label: 'Ended' },
];

function State({ expiresAt }: { expiresAt: string | null }) {
  const days = expiresAt === null ? Infinity : (Date.parse(expiresAt) - Date.now()) / 86_400_000;
  if (days <= 0) return <StatusBadge status="ended" tone="idle" />;
  if (days > 30) return <StatusBadge status="open" tone="good" />;
  const left = Math.ceil(days);
  return <StatusBadge status={left === 1 ? 'last day' : `${left} days left`} tone="move" />;
}

/** Everyone who can open a course or a book PDF, and until when. */
export default function AccessPage() {
  const [itemType, setItemType] = useState('');
  const list = useAdminList<AdminAccess>('access', '/entitlements', { itemType: itemType || undefined }, 25, useLinkedStatus(STATUS.map((s) => s.value)));
  const [open, setOpen] = useEditing<AdminAccess>();
  const removeAccess = useRemoveAccess();

  const columns: Column<AdminAccess>[] = [
    {
      head: 'Customer',
      kind: 'lead',
      cell: (a) => (
        <>
          {a.user ? <Link to={`/admin/users/${a.user.id}`}>{a.user.name}</Link> : '(deleted account)'}
          <small>{a.user?.email}</small>
        </>
      ),
    },
    {
      head: 'Can open',
      cell: (a) => (
        <>
          {a.itemTitle}
          <small>{a.itemType === 'course' ? 'Course' : 'Book PDF'}</small>
        </>
      ),
    },
    {
      head: 'Since',
      cell: (a) => (
        <>
          <span className="text-nowrap">{shortDate(a.grantedAt)}</span>
          <small>{a.isGift ? 'Given by an admin' : 'Bought'}</small>
        </>
      ),
    },
    { head: 'Last day', cell: (a) => <span className="text-nowrap">{a.expiresAt ? shortDate(a.expiresAt) : 'No end date'}</span> },
    { head: 'Status', cell: (a) => <State expiresAt={a.expiresAt} /> },
    {
      head: 'Actions',
      kind: 'actions',
      cell: (a) => (
        <>
          <button type="button" className="btn btn-sm btn-row" onClick={() => setOpen(a)}>
            Change last day
          </button>
          <button
            type="button"
            className="btn btn-sm btn-icon is-danger"
            title="Remove access"
            aria-label={`Remove ${a.user?.name ?? 'this person'}'s access to ${a.itemTitle}`}
            onClick={() => void removeAccess(a.id, a.itemTitle)}
          >
            <i className="fas fa-times" aria-hidden="true"></i>
          </button>
        </>
      ),
    },
  ];

  return (
    <>
      <PageTitle title="Access to courses and books">
        <button type="button" className="btn btn-admin" onClick={() => setOpen('new')}>
          Grant access
        </button>
      </PageTitle>
      <KeyFigures
        of={({ access: a }) => [
          { label: 'open now', value: a.active, status: 'active' },
          { label: a.endingSoon === 1 ? 'ends within 30 days' : 'end within 30 days', value: a.endingSoon, status: 'ending' },
          { label: 'ended', value: a.ended, status: 'ended' },
        ]}
        list={list}
      />
      <ListPanel list={list} columns={columns} empty="Nobody found.">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Customer, course or book" />
        <StatusFilter value={list.status} onChange={list.setStatus} options={STATUS} />
        <FilterSelect
          value={itemType}
          onChange={(v) => {
            setItemType(v);
            list.setPage(1);
          }}
          options={[
            { value: 'course', label: 'Courses' },
            { value: 'book_pdf', label: 'Book PDFs' },
          ]}
          all="Courses and books"
        />
      </ListPanel>
      {open === 'new' && <GiveAccess onClose={() => setOpen(null)} />}
      {open && open !== 'new' && <LastDay access={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function LastDay({ access, onClose }: { access: AdminAccess; onClose: () => void }) {
  const qc = useQueryClient();
  const today = indiaDay();
  const [day, setDay] = useState(access.expiresAt ? indiaDay(new Date(access.expiresAt)) : '');
  const [forever, setForever] = useState(access.expiresAt === null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // A year more: from the present end, or from today when it is over.
  const from = access.expiresAt && Date.parse(access.expiresAt) > Date.now() ? new Date(access.expiresAt) : new Date();
  const yearMore = indiaDay(courseAccessEnd(from));

  async function save() {
    setBusy(true);
    setError('');
    try {
      await adminApi.patch(`/entitlements/${access.id}`, { lastDay: forever ? null : day });
      toast('Last day saved');
      await qc.invalidateQueries({ queryKey: ['admin'] });
      onClose();
    } catch (err) {
      setError(fieldErrors(err).lastDay ?? errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <AdminModal title="Change last day" size="sm" onClose={onClose} footer={<FormActions save="Save last day" busy={busy} disabled={!forever && !day} onCancel={onClose} onSave={() => void save()} />}>
      <p>
        <strong>{access.user?.name ?? 'This person'}</strong> can open {access.itemTitle}. The customer is not emailed about the change.
      </p>
      <Field label="Last day" error={error}>
        <input type="date" className="form-control" min={today} value={forever ? '' : day} disabled={forever} onChange={(e) => setDay(e.target.value)} />
      </Field>
      <button
        type="button"
        className="btn btn-sm btn-row my-3"
        onClick={() => {
          setForever(false);
          setDay(yearMore);
        }}
      >
        One year more ({shortDate(`${yearMore}T12:00:00`)})
      </button>
      <Check label="No end date" checked={forever} onChange={(e) => setForever(e.target.checked)} />
    </AdminModal>
  );
}

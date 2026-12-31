import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { AdminBook, AdminCourse, AdminUser } from '@shared/types/admin';
import { adminApi } from './api';
import { Field, FormActions } from './form';
import { SearchBox } from './table';
import { AdminModal, confirmAction, errorMessage, toast } from './ui';

/** Takes away a course or a book PDF, after a confirmation. */
export function useRemoveAccess() {
  const qc = useQueryClient();
  return async (id: string, title: string) => {
    const ok = await confirmAction(
      'Remove access?',
      `The user will no longer be able to open "${title}". A manual grant's ₹0 record is deleted; a paid purchase is marked "Access revoked by admin" so the user can buy it again. Hard-copy orders are not changed.`,
      'Remove',
      true,
    );
    if (!ok) return;
    try {
      await adminApi.del(`/entitlements/${id}`);
      toast('Access removed');
      await qc.invalidateQueries({ queryKey: ['admin'] });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
}

type Person = Pick<AdminUser, 'id' | 'name' | 'email'>;

function PersonPicker({ onPick }: { onPick: (user: Person) => void }) {
  const [q, setQ] = useState('');
  const { data } = useQuery({
    queryKey: ['admin', 'users', 'pick', q],
    queryFn: () => adminApi.list<AdminUser>('/users', { q, pageSize: 6 }),
    enabled: q.trim().length > 1,
  });
  return (
    <div className="mb-3">
      <span className="form-label">Customer</span>
      <SearchBox value={q} onChange={setQ} placeholder="Name or email" />
      <ul className="pick-list">
        {q.trim().length > 1 && data?.data.length === 0 && <li>Nobody found. The person needs an account on the website first.</li>}
        {q.trim().length > 1 &&
          data?.data.map((u) => (
            <li key={u.id}>
              <button type="button" onClick={() => onPick(u)}>
                {u.name} <small>{u.email}</small>
              </button>
            </li>
          ))}
      </ul>
    </div>
  );
}

/** Opens a course or a book PDF for a customer without a payment on the website. */
export function GiveAccess({ user: known, onClose }: { user?: Person; onClose: () => void }) {
  const qc = useQueryClient();
  const [user, setUser] = useState<Person | null>(known ?? null);
  const [itemType, setItemType] = useState<'course' | 'book_pdf'>('course');
  const [itemId, setItemId] = useState('');
  const [busy, setBusy] = useState(false);
  const { data: courses } = useQuery({ queryKey: ['admin', 'courses', 'all'], queryFn: () => adminApi.list<AdminCourse>('/courses', { pageSize: 200 }) });
  const { data: books } = useQuery({ queryKey: ['admin', 'books', 'all'], queryFn: () => adminApi.list<AdminBook>('/books', { pageSize: 200 }) });
  const options: { id: string; title: string }[] | undefined = itemType === 'course' ? courses?.data : books?.data;

  async function give() {
    if (!itemId || !user) return;
    setBusy(true);
    try {
      await adminApi.post('/entitlements', { userId: user.id, itemType, itemId });
      toast('Access granted');
      await qc.invalidateQueries({ queryKey: ['admin'] });
      onClose();
    } catch (err) {
      toast(errorMessage(err), 'error');
      setBusy(false);
    }
  }

  return (
    <AdminModal title="Grant access" onClose={onClose} footer={<FormActions save="Grant access" busy={busy} disabled={!itemId || !user} onCancel={onClose} onSave={() => void give()} />}>
      <p>
        For a payment received outside the website, or a gift. It is recorded as a ₹0 approved order. A course is open for 1 year, a book PDF without an end
        date.
      </p>
      {!known && user && (
        <div className="picked mb-3">
          <span>
            {user.name}
            <small>{user.email}</small>
          </span>
          <button type="button" className="btn btn-sm btn-row" onClick={() => setUser(null)}>
            Change
          </button>
        </div>
      )}
      {!user && <PersonPicker onPick={setUser} />}
      <div className="row g-3">
        <Field className="col-sm-4" label="Type">
          <select
            className="form-select"
            value={itemType}
            onChange={(e) => {
              setItemType(e.target.value as 'course' | 'book_pdf');
              setItemId('');
            }}
          >
            <option value="course">Course</option>
            <option value="book_pdf">Book PDF</option>
          </select>
        </Field>
        <Field className="col-sm-8" label="Item">
          <select className="form-select" value={itemId} onChange={(e) => setItemId(e.target.value)}>
            <option value="">Choose…</option>
            {options?.map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </AdminModal>
  );
}

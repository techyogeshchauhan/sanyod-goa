import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { KEEP_YEARS } from '@shared/constants';
import type { OldData, PersonalData } from '@shared/types/admin';
import { grouped, shortDate } from '@/utils/format';
import { useAdminAuth } from '../AdminAuth';
import { adminApi } from '../api';
import { Field, fieldErrors } from '../form';
import { useLinked } from '../table';
import { confirmAction, errorMessage, Facts, Loading, PageTitle, QueryError, toast } from '../ui';

const years = (n: number) => `${n} ${n === 1 ? 'year' : 'years'}`;
const total = (counts: object) => (Object.values(counts) as number[]).reduce((a, b) => a + b, 0);
/** Rows with their number; nothing where there is none. */
const rows = (items: [string, number][]): [string, string | false][] => items.map(([label, n]) => [label, n > 0 && grouped(n)]);

/** Deletes what the website knows about a person, and records that are older than the privacy policy allows. */
export default function PersonalDataPage() {
  const isSuper = useAdminAuth().admin?.role === 'superadmin';
  if (!isSuper) return <div className="alert alert-warning">Only a super admin can delete personal data.</div>;
  return (
    <>
      <PageTitle title="Personal data" />
      <p className="admin-lead">The privacy policy promises that people can have their data deleted, and that old records go after a fixed time.</p>
      <OnePerson />
      <OldRecords />
    </>
  );
}

function OnePerson() {
  const qc = useQueryClient();
  const { q } = useLinked();
  const [email, setEmail] = useState(q ?? '');
  const [found, setFound] = useState<PersonalData | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function look(address: string) {
    setBusy(true);
    setError('');
    setFound(null);
    try {
      setFound(await adminApi.post<PersonalData>('/personal-data/find', { email: address }));
    } catch (err) {
      setError(fieldErrors(err).email ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  // Opened from a customer's page: show that person at once.
  useEffect(() => {
    if (q) void look(q);
  }, [q]);

  async function remove(d: PersonalData) {
    const who = d.account?.name ? `${d.account.name} (${d.email})` : d.email;
    if (!(await confirmAction(`Delete the data of ${who}?`, 'This cannot be undone. The person can no longer log in or open anything they bought.', 'Delete for good', true))) return;
    setBusy(true);
    try {
      await adminApi.post('/personal-data/delete', { email: d.email });
      toast('Data deleted');
      setFound(null);
      setEmail('');
      await qc.invalidateQueries({ queryKey: ['admin'] });
    } catch (err) {
      toast(errorMessage(err), 'error');
      await look(d.email);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="admin-panel">
      <h2>Delete one person's data</h2>
      <form
        className="lookup"
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void look(email);
        }}
      >
        <Field label="Email address" error={error} hint="Delete only when the request came from this address. Otherwise anybody could have somebody else's account deleted.">
          <input type="email" className="form-control" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <button type="submit" className="btn btn-primary" disabled={busy || !email.trim()}>
          Look up
        </button>
      </form>
      {found && <Found data={found} busy={busy} onDelete={() => void remove(found)} />}
    </section>
  );
}

function Found({ data: d, busy, onDelete }: { data: PersonalData; busy: boolean; onDelete: () => void }) {
  const open = total(d.open);
  if (!d.account && !total(d.removes) && !total(d.keeps)) return <p className="mb-0 mt-3">Nothing is stored under this email address.</p>;
  return (
    <div className="lookup-result">
      <h3>Is deleted for good</h3>
      <Facts
        items={[
          ['Account', d.account && `${d.account.name}, since ${shortDate(d.account.createdAt)}`],
          ...rows([
            ['Courses and PDFs open', d.removes.access],
            ['Payment screenshots', d.removes.screenshots],
            ['Consultation requests', d.removes.consultations],
            ['Messages', d.removes.messages],
            ['Newsletter', d.removes.newsletter],
            ['Free seats booked', d.removes.freeBookings],
          ]),
        ]}
      />
      {total(d.keeps) > 0 && (
        <>
          <h3>Stays for the accounts</h3>
          <Facts items={rows([['Payments', d.keeps.payments], ['Book orders', d.keeps.orders], ['Paid seats', d.keeps.bookings]])} />
          <p className="form-text">With the name, and the delivery address of printed books. Email address and phone number are removed.</p>
        </>
      )}
      {open > 0 && (
        <div className="alert alert-warning" role="status">
          <strong>Finish this first:</strong>
          <ul className="mb-0">
            {d.open.payments > 0 && <li><Link to="/admin/payments" state={{ status: 'pending' }}>Payments to check: {d.open.payments}</Link></li>}
            {d.open.orders > 0 && <li><Link to="/admin/orders">Books not delivered yet: {d.open.orders}</Link></li>}
            {d.open.bookings > 0 && <li><Link to="/admin/bookings" state={{ status: 'pending' }}>Bookings to check: {d.open.bookings}</Link></li>}
          </ul>
        </div>
      )}
      <button type="button" className="btn btn-danger" disabled={busy || open > 0} onClick={onDelete}>
        Delete for good
      </button>
      <p className="form-text mb-0">The website sends no email about it: please answer the person yourself.</p>
    </div>
  );
}

function OldRecords() {
  const qc = useQueryClient();
  const { data, error, refetch } = useQuery({ queryKey: ['admin', 'old-data'], queryFn: () => adminApi.get<OldData>('/personal-data/old') });
  const [busy, setBusy] = useState(false);

  async function remove(n: number) {
    if (!(await confirmAction(`Delete ${n} old ${n === 1 ? 'record' : 'records'}?`, 'This cannot be undone.', 'Delete for good', true))) return;
    setBusy(true);
    try {
      await adminApi.post('/personal-data/old/delete', {});
      toast('Old records deleted');
      await qc.invalidateQueries({ queryKey: ['admin'] });
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  const due = data ? total(data) : 0;
  return (
    <section className="admin-panel is-old">
      <h2>Old records</h2>
      {error && !data ? <QueryError error={error} onRetry={() => void refetch()} /> : !data ? <Loading /> : (
        <>
          <Facts
            items={[
              [`Consultation requests older than ${years(KEEP_YEARS.consultations)}`, grouped(data.consultations)],
              [`Messages older than ${years(KEEP_YEARS.messages)}`, grouped(data.messages)],
              ['Newsletter addresses switched off', grouped(data.newsletter)],
            ]}
          />
          <button type="button" className="btn btn-danger" disabled={busy || due === 0} onClick={() => void remove(due)}>
            Delete old records
          </button>
          <p className="form-text mb-0">Nothing is deleted by itself. Please look here about once a month.</p>
        </>
      )}
    </section>
  );
}

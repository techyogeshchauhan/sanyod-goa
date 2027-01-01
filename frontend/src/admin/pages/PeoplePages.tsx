import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ADMIN_ROLES, MESSAGE_STATUSES } from '@shared/constants';
import type {
  AdminAccount,
  AdminMessage,
  AdminSettings,
  AdminSubscriber,
  AdminUser,
  AdminUserDetail,
  AuditEntry,
} from '@shared/types/admin';
import { PasswordInput } from '@/components/common/PasswordInput';
import { dateTime, shortDate } from '@/utils/format';
import { GiveAccess, useRemoveAccess } from '../access';
import { useAdminAuth } from '../AdminAuth';
import { adminApi, toFormData } from '../api';
import { Check, Field, fieldErrors, FormActions, FormErrors, FormSection, ImageInput } from '../form';
import { DownloadList } from '../DownloadList';
import { KeyFigures } from '../KeyFigures';
import { DataTable, ListPanel, SearchBox, StatusFilter, useAdminList, useEditing, useLinked, type Column } from '../table';
import { AdminModal, confirmAction, errorMessage, Facts, Loading, money, PageTitle, QueryError, StatusBadge, toast } from '../ui';
import { confirmUpiChange } from '../UpiFields';

const TYPE = { book_pdf: 'Book (PDF)', book_hardcopy: 'Book (hard copy)', course: 'Course' } as const;
const ROLE: Record<AdminAccount['role'], string> = { admin: 'Admin', superadmin: 'Super admin' };

// ---- Users --------------------------------------------------------------------------

const USER_COLUMNS: Column<AdminUser>[] = [
  {
    head: 'Name',
    kind: 'lead',
    cell: (u) => (
      <>
        <strong>{u.name}</strong>
        <small>{u.email}</small>
      </>
    ),
  },
  { head: 'Registered', cell: (u) => dateTime(u.createdAt) },
  { head: 'Last login', cell: (u) => (u.lastLoginAt ? dateTime(u.lastLoginAt) : '—') },
  { head: 'Orders', kind: 'num', cell: (u) => u.payments },
  { head: 'Status', cell: (u) => <StatusBadge status={u.isActive ? 'active' : 'inactive'} /> },
  {
    head: 'Actions',
    kind: 'actions',
    cell: (u) => (
      <Link to={`/admin/users/${u.id}`} className="btn btn-sm btn-row">
        Open
      </Link>
    ),
  },
];

export function UsersPage() {
  const list = useAdminList<AdminUser>('users', '/users');
  return (
    <>
      <PageTitle title="Users">
        <DownloadList kind="users" list={list} />
      </PageTitle>
      <KeyFigures
        of={({ users: u }) => [
          { label: 'registered', value: u.total, status: '' },
          { label: 'new in 30 days', value: u.new30 },
          { label: 'logged in during the last 30 days', value: u.active30 },
          { label: 'deactivated', value: u.inactive, status: 'inactive' },
        ]}
        list={list}
      />
      <ListPanel list={list} columns={USER_COLUMNS} empty="No users found.">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Name or email" />
        <StatusFilter value={list.status} onChange={list.setStatus} options={['active', 'inactive']} />
      </ListPanel>
    </>
  );
}

const PURCHASE_COLUMNS: Column<AdminUserDetail['purchases'][number]>[] = [
  {
    head: 'Order',
    kind: 'lead',
    cell: (p) => (
      <>
        <Link to={`/admin/payments?open=${p.id}`}>{p.orderNumber}</Link>
        <small>{dateTime(p.createdAt)}</small>
      </>
    ),
  },
  {
    head: 'Item',
    cell: (p) => (
      <>
        {p.itemTitle}
        <small>{TYPE[p.itemType]}</small>
      </>
    ),
  },
  { head: 'Amount', kind: 'num', cell: (p) => money(p.amount) },
  { head: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
];

const BackToUsers = () => (
  <Link to="/admin/users" className="admin-back">
    All users
  </Link>
);

export function UserDetailPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const { data: u, isLoading, error, refetch } = useQuery({ queryKey: ['admin', 'user', id], queryFn: () => adminApi.get<AdminUserDetail>(`/users/${id}`) });
  const [granting, setGranting] = useState(false);
  const removeAccess = useRemoveAccess();
  const isSuper = useAdminAuth().admin?.role === 'superadmin';
  if (error && !u) {
    return (
      <>
        <BackToUsers />
        <PageTitle title="User" />
        <QueryError error={error} onRetry={() => void refetch()} />
      </>
    );
  }
  if (isLoading || !u) return <Loading />;

  async function toggleActive() {
    if (!u) return;
    const ok = await confirmAction(
      u.isActive ? 'Deactivate this account?' : 'Activate this account?',
      u.isActive ? 'The user can no longer log in, buy, or open their books and courses.' : 'The user can log in again.',
      u.isActive ? 'Deactivate' : 'Activate',
      u.isActive,
    );
    if (!ok) return;
    try {
      await adminApi.patch(`/users/${u.id}`, { isActive: !u.isActive });
      toast('Account updated');
      await qc.invalidateQueries({ queryKey: ['admin'] });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  return (
    <>
      <BackToUsers />
      <PageTitle title={u.name}>
        {!u.deletedAt && (
          <>
            {isSuper && (
              <Link to="/admin/personal-data" state={{ q: u.email }} className="btn btn-row">
                Delete data…
              </Link>
            )}
            <button className={`btn ${u.isActive ? 'btn-outline-danger' : 'btn-success'}`} onClick={toggleActive}>
              {u.isActive ? 'Deactivate account' : 'Activate account'}
            </button>
          </>
        )}
      </PageTitle>
      {u.deletedAt && <div className="alert alert-warning">The personal data was deleted on {shortDate(u.deletedAt)}. Only the sales records are left.</div>}
      <div className="person">
        <div>
          <section className="admin-panel">
            <h2>Account</h2>
            <Facts
              items={[
                ['Email', !u.deletedAt && <a href={`mailto:${u.email}`}>{u.email}</a>],
                ['Status', <StatusBadge status={u.deletedAt ? 'deleted' : u.isActive ? 'active' : 'inactive'} />],
                ['Registered', dateTime(u.createdAt)],
                ['Last login', u.lastLoginAt ? dateTime(u.lastLoginAt) : '—'],
                ['Consultations', String(u.consultations)],
                ['Event bookings', String(u.bookings)],
                ['Old site id', u.legacyId],
              ]}
            />
          </section>
          <section className="admin-panel">
            <div className="admin-panel-head">
              <h2>Access</h2>
              {!u.deletedAt && (
                <button className="btn btn-sm btn-row" onClick={() => setGranting(true)}>
                  Grant access
                </button>
              )}
            </div>
            {u.entitlements.length === 0 && <p className="form-text mb-0">No books or courses yet.</p>}
            {u.entitlements.map((g) => (
              <div key={g.id} className="picked">
                <span>
                  {g.itemTitle}
                  <small>
                    {g.itemType === 'course' ? 'Course' : 'Book PDF'}, since {shortDate(g.grantedAt)}
                    {g.expiresAt && `, ${new Date(g.expiresAt) < new Date() ? 'ended' : 'until'} ${shortDate(g.expiresAt)}`}
                  </small>
                </span>
                <button className="btn btn-sm btn-icon is-danger" title="Remove access" aria-label={`Remove access to ${g.itemTitle}`} onClick={() => void removeAccess(g.id, g.itemTitle)}>
                  <i className="fas fa-times" aria-hidden="true"></i>
                </button>
              </div>
            ))}
          </section>
        </div>
        <section className="admin-panel is-list">
          <div className="admin-panel-head">
            <h2>Orders and payments</h2>
          </div>
          <DataTable rows={u.purchases} columns={PURCHASE_COLUMNS} empty="No orders." />
        </section>
      </div>
      {granting && <GiveAccess user={u} onClose={() => setGranting(false)} />}
    </>
  );
}

// ---- Messages -------------------------------------------------------------------------

export function MessagesPage() {
  const [kind, setKind] = useState<'contact' | 'guidance'>(useLinked().tab === 'guidance' ? 'guidance' : 'contact');
  const list = useAdminList<AdminMessage>(`messages-${kind}`, '/messages', { kind });
  const [open, setOpen] = useState<AdminMessage | null>(null);
  const qc = useQueryClient();

  async function mark(m: AdminMessage, status: AdminMessage['status']) {
    try {
      await adminApi.patch(`/messages/${m.kind}/${m.id}`, { status });
      await qc.invalidateQueries({ queryKey: ['admin'] });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  // Each tab starts on page 1 with no search (the other tab's page may not exist here).
  function switchKind(next: 'contact' | 'guidance') {
    if (next === kind) return;
    list.reset();
    setKind(next);
  }

  function view(m: AdminMessage) {
    setOpen(m);
    if (m.status === 'new') void mark(m, 'read');
  }

  const columns: Column<AdminMessage>[] = [
    {
      head: 'From',
      kind: 'lead',
      cell: (m) => (
        <>
          {m.name}
          <small>{m.email}</small>
        </>
      ),
    },
    { head: 'Subject', cell: (m) => m.subject },
    { head: 'Received', cell: (m) => dateTime(m.createdAt) },
    { head: 'Status', cell: (m) => <StatusBadge status={m.status} /> },
    {
      head: 'Actions',
      kind: 'actions',
      cell: (m) => (
        <button className={`btn btn-sm ${m.status === 'new' ? 'btn-admin' : 'btn-row'}`} onClick={() => view(m)}>
          Read
        </button>
      ),
    },
  ];

  return (
    <>
      <PageTitle title="Messages" />
      <KeyFigures
        of={({ messages: m }) => [
          { label: 'new from the contact form', value: m.contact, wait: m.contact > 0 },
          { label: m.guidance === 1 ? 'new free consultation request' : 'new free consultation requests', value: m.guidance, wait: m.guidance > 0 },
          { label: 'received in 30 days', value: m.received30 },
        ]}
      />
      <div className="tab-pair mb-3" role="tablist" aria-label="Kind of message">
        <button type="button" role="tab" aria-selected={kind === 'contact'} onClick={() => switchKind('contact')}>
          Contact form
        </button>
        <button type="button" role="tab" aria-selected={kind === 'guidance'} onClick={() => switchKind('guidance')}>
          Free consultation requests
        </button>
      </div>
      <ListPanel list={list} columns={columns} empty="No messages." rowClass={(m) => (m.status === 'new' ? 'is-new' : '')}>
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Name, email or text" />
        <StatusFilter value={list.status} onChange={list.setStatus} options={MESSAGE_STATUSES} />
      </ListPanel>
      {open && (
        <AdminModal
          title={open.subject}
          onClose={() => setOpen(null)}
          footer={
            <>
              <button
                className="btn btn-row me-auto"
                onClick={() => {
                  void mark(open, 'new');
                  setOpen(null);
                }}
              >
                Mark unread
              </button>
              <button className="btn btn-secondary" onClick={() => setOpen(null)}>
                Close
              </button>
              <a
                className="btn btn-admin"
                href={`mailto:${open.email}?subject=${encodeURIComponent(`Re: ${open.subject}`)}`}
                onClick={() => void mark(open, 'replied')}
              >
                Reply by email
              </a>
            </>
          }
        >
          <Facts
            items={[
              [
                'From',
                <>
                  {open.name}
                  <small>{open.email}</small>
                </>,
              ],
              ['Received', dateTime(open.createdAt)],
              ...Object.entries(open.details).map(([k, val]): [string, string] => [k, String(val)]),
            ]}
          />
          <div className="message-body">{open.body || 'No message text.'}</div>
        </AdminModal>
      )}
    </>
  );
}

// ---- Newsletter -----------------------------------------------------------------------------

export function NewsletterPage() {
  const list = useAdminList<AdminSubscriber>('subscribers', '/newsletter-subscribers');
  const qc = useQueryClient();
  async function toggle(s: AdminSubscriber) {
    try {
      await adminApi.patch(`/newsletter-subscribers/${s.id}`, { isActive: !s.isActive });
      await qc.invalidateQueries({ queryKey: ['admin', 'subscribers'] });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }
  const columns: Column<AdminSubscriber>[] = [
    { head: 'Email', kind: 'lead', cell: (s) => s.email },
    { head: 'Subscribed', cell: (s) => dateTime(s.subscribedAt) },
    { head: 'Status', cell: (s) => <StatusBadge status={s.isActive ? 'active' : 'inactive'} /> },
    {
      head: 'Actions',
      kind: 'actions',
      cell: (s) => (
        <button className="btn btn-sm btn-row" onClick={() => void toggle(s)}>
          {s.isActive ? 'Unsubscribe' : 'Resubscribe'}
        </button>
      ),
    },
  ];
  return (
    <>
      <PageTitle title="Newsletter Subscribers">
        <a
          className="btn btn-admin"
          href={adminApi.fileUrl(`/newsletter-subscribers?format=csv${list.q ? `&q=${encodeURIComponent(list.q)}` : ''}`)}
          title={list.q ? 'Exports the active subscribers matching the search' : 'Exports all active subscribers'}
        >
          Export CSV
        </a>
      </PageTitle>
      <KeyFigures
        of={({ newsletter: s }) => [
          { label: s.active === 1 ? 'subscriber' : 'subscribers', value: s.active },
          { label: 'new in 30 days', value: s.new30 },
          { label: 'unsubscribed', value: s.unsubscribed },
        ]}
      />
      <ListPanel list={list} columns={columns} empty="No subscribers found.">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Email" />
      </ListPanel>
    </>
  );
}

const NETWORK = { facebook: 'Facebook', twitter: 'Twitter', instagram: 'Instagram', linkedin: 'LinkedIn' } as const;

// ---- Settings ---------------------------------------------------------------------------------

export function SettingsPage() {
  const qc = useQueryClient();
  const { admin: me } = useAdminAuth();
  const isSuper = me?.role === 'superadmin';
  const { data, error, refetch } = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => adminApi.get<AdminSettings>('/settings'), enabled: isSuper });
  // The visitors field can be empty while it is being typed.
  const [v, setV] = useState<(Omit<AdminSettings, 'visitorsBefore'> & { visitorsBefore: number | '' }) | null>(null);
  const [qrBooks, setQrBooks] = useState<File | null>(null);
  const [qrCourses, setQrCourses] = useState<File | null>(null);
  const [removeQr, setRemoveQr] = useState({ books: false, courses: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (data) setV(data);
  }, [data]);
  // Settings decide where customers send money (docs/03 §3.2): the API refuses other admins too.
  if (!isSuper) return <div className="alert alert-warning">Only a super admin can change the site settings.</div>;
  if (error && !v) return <QueryError error={error} onRetry={() => void refetch()} />;
  if (!v) return <Loading />;
  const set = (k: 'upiIdDefault' | 'upiIdBooks' | 'contactEmail' | 'contactPhone' | 'location' | 'adminNotifyEmail') =>
    (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => (s ? { ...s, [k]: e.target.value } : s));

  async function save() {
    if (!v || !data) return;
    if (v.upiIdDefault.trim() !== data.upiIdDefault && !(await confirmUpiChange('courses and programmes without their own UPI ID', data.upiIdDefault, v.upiIdDefault.trim()))) return;
    const oldBooks = data.upiIdBooks || (data.oldBookUpiIds ? `${data.oldBookUpiIds.pdf || 'none'} (PDF) and ${data.oldBookUpiIds.hardcopy || 'none'} (hard copy)` : '');
    if (v.upiIdBooks.trim() !== data.upiIdBooks && !(await confirmUpiChange('all books, PDF and hard copy', oldBooks, v.upiIdBooks.trim()))) return;
    setBusy(true);
    setErrors({});
    try {
      const { qrImageBooks: _b, qrImageCourses: _c, oldBookUpiIds: _o, socialLinks, workingHours, ...fields } = v;
      await adminApi.form(
        'put',
        '/settings',
        toFormData({
          ...fields,
          workingHours: JSON.stringify(workingHours),
          facebookUrl: socialLinks.facebook,
          twitterUrl: socialLinks.twitter,
          instagramUrl: socialLinks.instagram,
          linkedinUrl: socialLinks.linkedin,
          removeQrImageBooks: !qrBooks && removeQr.books,
          removeQrImageCourses: !qrCourses && removeQr.courses,
        }, { qrImageBooks: qrBooks, qrImageCourses: qrCourses }),
      );
      toast('Settings saved');
      setQrBooks(null);
      setQrCourses(null);
      setRemoveQr({ books: false, courses: false });
      await qc.invalidateQueries({ queryKey: ['admin', 'settings'] });
      await qc.invalidateQueries({ queryKey: ['settings'] });
    } catch (e) {
      setErrors(fieldErrors(e));
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  const setHours = (index: number, k: 'label' | 'value') => (e: React.ChangeEvent<HTMLInputElement>) =>
    setV({ ...v, workingHours: v.workingHours.map((item, i) => (i === index ? { ...item, [k]: e.target.value } : item)) });

  return (
    <>
      <PageTitle title="Settings" />
      <div className="admin-panel settings">
        <FormSection
          title="Payments (UPI)"
          hint="Customers pay by UPI and send a transaction ID and proof. The QR code is drawn from the UPI ID and price. Upload a picture only if your bank gave you a special one; it is removed when you change its UPI ID."
        >
          {v.oldBookUpiIds && (
            <div className="col-12">
              <div className="alert alert-warning mb-0">
                <strong>Books still use two separate UPI IDs:</strong> {v.oldBookUpiIds.pdf || 'none'} for PDFs and {v.oldBookUpiIds.hardcopy || 'none'} for hard
                copies. Enter one UPI ID for books below to replace both.
              </div>
            </div>
          )}
          <Field className="col-md-6" label="UPI ID for books (PDF and hard copy)" error={errors.upiIdBooks}>
            <input className="form-control" value={v.upiIdBooks} onChange={set('upiIdBooks')} placeholder="name@bank" autoComplete="off" />
          </Field>
          <Field
            className="col-md-6"
            label="UPI ID for courses and programmes"
            hint="Used by every course and programme that has no UPI ID of its own."
            error={errors.upiIdDefault}
          >
            <input className="form-control" value={v.upiIdDefault} onChange={set('upiIdDefault')} placeholder="name@bank" autoComplete="off" />
          </Field>
          <div className="col-md-6">
            <ImageInput
              label="Own QR picture: books (optional)"
              current={removeQr.books ? null : v.qrImageBooks}
              file={qrBooks}
              onFile={setQrBooks}
              error={errors.qrImageBooks}
            />
            {v.qrImageBooks && !qrBooks && (
              <Check className="mt-2" label="Remove this QR code" checked={removeQr.books} onChange={(e) => setRemoveQr({ ...removeQr, books: e.target.checked })} />
            )}
          </div>
          <div className="col-md-6">
            <ImageInput
              label="Own QR picture: courses and programmes (optional)"
              current={removeQr.courses ? null : v.qrImageCourses}
              file={qrCourses}
              onFile={setQrCourses}
              error={errors.qrImageCourses}
            />
            {v.qrImageCourses && !qrCourses && (
              <Check
                className="mt-2"
                label="Remove this QR code"
                checked={removeQr.courses}
                onChange={(e) => setRemoveQr({ ...removeQr, courses: e.target.checked })}
              />
            )}
          </div>
        </FormSection>
        <FormSection title="Contact details" hint="Shown on the Contact page and in the footer.">
          <Field className="col-md-6" label="Contact email" error={errors.contactEmail}>
            <input className="form-control" value={v.contactEmail} onChange={set('contactEmail')} />
          </Field>
          <Field className="col-md-6" label="Contact phone" error={errors.contactPhone}>
            <input className="form-control" value={v.contactPhone} onChange={set('contactPhone')} />
          </Field>
          <Field className="col-12" label="Location" error={errors.location}>
            <input className="form-control" value={v.location} onChange={set('location')} />
          </Field>
        </FormSection>
        <FormSection title="Opening hours">
          <div className="col-12">
            {v.workingHours.map((hour, index) => (
              <div className="hours-row" key={index}>
                <input className="form-control" aria-label="Opening hours label" placeholder="Day or label" value={hour.label} onChange={setHours(index, 'label')} />
                <input className="form-control" aria-label="Opening hours" placeholder="Hours or closed" value={hour.value} onChange={setHours(index, 'value')} />
                <button type="button" className="btn btn-row is-danger" onClick={() => setV({ ...v, workingHours: v.workingHours.filter((_, i) => i !== index) })}>
                  Remove
                </button>
              </div>
            ))}
            <button type="button" className="btn btn-sm btn-row" onClick={() => setV({ ...v, workingHours: [...v.workingHours, { label: '', value: '' }] })}>
              Add row
            </button>
          </div>
        </FormSection>
        <FormSection title="Social profiles">
          {(Object.keys(NETWORK) as (keyof typeof NETWORK)[]).map((network) => (
            <Field className="col-md-6" key={network} label={`${NETWORK[network]} URL`} error={errors[`${network}Url`]}>
              <input
                className="form-control"
                type="url"
                value={v.socialLinks[network]}
                onChange={(e) => setV({ ...v, socialLinks: { ...v.socialLinks, [network]: e.target.value } })}
              />
            </Field>
          ))}
        </FormSection>
        <FormSection title="Notifications">
          <Field
            className="col-md-6"
            label="Send new-order alerts to"
            hint="New orders, messages and requests are emailed here. Leave it empty to turn the alerts off."
            error={errors.adminNotifyEmail}
          >
            <input className="form-control" value={v.adminNotifyEmail} onChange={set('adminNotifyEmail')} placeholder="empty = no email alerts" />
          </Field>
        </FormSection>
        <FormSection title="Visitor counter">
          <Field
            className="col-md-6"
            label="Visitors before the counter started"
            hint="Added to the number shown on the site. Enter only a real figure from the old site's statistics; leave it at 0 if you don't have one."
            error={errors.visitorsBefore}
          >
            <input
              className="form-control"
              type="number"
              min={0}
              step={1}
              value={v.visitorsBefore}
              onChange={(e) => setV({ ...v, visitorsBefore: e.target.value === '' ? '' : Number(e.target.value) })}
            />
          </Field>
        </FormSection>
        {/* The button stays in view on this long page, with any error that has no field of its own right above it. */}
        <div className="save-bar">
          <FormErrors errors={errors} shown={SETTINGS_INLINE} labels={settingsErrorLabels(v.workingHours.length)} />
          <button className="btn btn-admin" disabled={busy} onClick={save}>
            {busy && <span className="spinner-border spinner-border-sm" aria-hidden="true"></span>}
            Save settings
          </button>
        </div>
      </div>
    </>
  );
}

/** Settings fields with an inline error; the rest (opening hours rows) are listed above the button. */
const SETTINGS_INLINE = [
  'upiIdDefault', 'upiIdBooks', 'qrImageBooks', 'qrImageCourses', 'contactEmail', 'contactPhone', 'location',
  'facebookUrl', 'twitterUrl', 'instagramUrl', 'linkedinUrl', 'adminNotifyEmail', 'visitorsBefore',
];
function settingsErrorLabels(rows: number): Record<string, string> {
  const labels: Record<string, string> = { workingHours: 'Opening hours' };
  for (let i = 0; i < rows; i++) {
    labels[`workingHours.${i}.label`] = `Opening hours, row ${i + 1} (day)`;
    labels[`workingHours.${i}.value`] = `Opening hours, row ${i + 1} (hours)`;
  }
  return labels;
}

// ---- Admin accounts (super admin) -------------------------------------------------------------------

export function AdminsPage() {
  const qc = useQueryClient();
  const { admin: me } = useAdminAuth();
  const isSuper = me?.role === 'superadmin';
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin', 'admins'],
    queryFn: () => adminApi.get<AdminAccount[]>('/admins'),
    enabled: isSuper,
  });
  const [editing, setEditing] = useEditing<AdminAccount>();
  if (!isSuper || !me) return <div className="alert alert-warning">Only a super admin can manage admin accounts.</div>;

  const columns: Column<AdminAccount>[] = [
    {
      head: 'Username',
      kind: 'lead',
      cell: (a) => (
        <>
          <strong>{a.username}</strong>
          {a.id === me.id && ' (you)'}
        </>
      ),
    },
    {
      head: 'Name',
      cell: (a) => (
        <>
          {a.name || '—'}
          {a.email && <small>{a.email}</small>}
        </>
      ),
    },
    { head: 'Role', cell: (a) => ROLE[a.role] },
    { head: 'Last login', cell: (a) => (a.lastLoginAt ? dateTime(a.lastLoginAt) : '—') },
    { head: 'Status', cell: (a) => <StatusBadge status={a.isActive ? 'active' : 'inactive'} /> },
    {
      head: 'Actions',
      kind: 'actions',
      cell: (a) => (
        <button className="btn btn-sm btn-row" onClick={() => setEditing(a)}>
          Edit
        </button>
      ),
    },
  ];

  return (
    <>
      <PageTitle title="Admin Accounts">
        <button className="btn btn-admin" onClick={() => setEditing('new')}>
          Add admin
        </button>
      </PageTitle>
      {error && <QueryError error={error} onRetry={() => void refetch()} />}
      {isLoading && <Loading />}
      {data && (
        <section className="admin-panel is-list">
          <DataTable rows={data} columns={columns} empty="No admin accounts." />
        </section>
      )}
      {editing && (
        <AdminForm
          account={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(id) => {
            void qc.invalidateQueries({ queryKey: ['admin', 'admins'] });
            // Editing yourself: refresh the name shown in the sidebar.
            if (id === me.id) void qc.invalidateQueries({ queryKey: ['admin', 'me'] });
          }}
        />
      )}
    </>
  );
}

function AdminForm({ account, onClose, onSaved }: { account: AdminAccount | null; onClose: () => void; onSaved: (id: string) => void }) {
  const [v, setV] = useState({
    username: account?.username ?? '',
    name: account?.name ?? '',
    email: account?.email ?? '',
    role: account?.role ?? 'admin',
    isActive: account?.isActive ?? true,
    password: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    setErrors({});
    try {
      const saved = account
        ? await adminApi.patch<AdminAccount>(`/admins/${account.id}`, { name: v.name, email: v.email, role: v.role, isActive: v.isActive, password: v.password || undefined })
        : await adminApi.post<AdminAccount>('/admins', { username: v.username, name: v.name, email: v.email, role: v.role, password: v.password });
      toast('Admin saved');
      onSaved(saved.id);
      onClose();
    } catch (e) {
      setErrors(fieldErrors(e));
      toast(errorMessage(e), 'error');
      setBusy(false);
    }
  }
  return (
    <AdminModal
      title={account ? `Edit ${account.username}` : 'Add admin'}
      onClose={onClose}
      footer={<FormActions save="Save admin" busy={busy} onCancel={onClose} onSave={save} />}
    >
      <FormErrors errors={errors} shown={['username', 'name', 'email', 'role', 'password']} />
      <div className="row g-3">
        <Field className="col-md-6" label="Username" error={errors.username}>
          <input className="form-control" value={v.username} disabled={Boolean(account)} onChange={(e) => setV({ ...v, username: e.target.value })} />
        </Field>
        <Field className="col-md-6" label="Role" hint="Only super admins can open Settings and Admin Accounts." error={errors.role}>
          <select className="form-select" value={v.role} onChange={(e) => setV({ ...v, role: e.target.value as AdminAccount['role'] })}>
            {ADMIN_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE[r]}
              </option>
            ))}
          </select>
        </Field>
        <Field className="col-md-6" label="Name" error={errors.name}>
          <input className="form-control" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field className="col-md-6" label="Email" error={errors.email}>
          <input className="form-control" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
        </Field>
        <Field className="col-md-6" label={account ? 'New password (leave empty to keep)' : 'Password'} error={errors.password}>
          <PasswordInput autoComplete="new-password" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} />
        </Field>
        {account && <Check className="col-12" label="Active" checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} />}
      </div>
    </AdminModal>
  );
}

// ---- Activity log ---------------------------------------------------------------------------------------

const ACTIVITY_COLUMNS: Column<AuditEntry>[] = [
  { head: 'Action', kind: 'lead', cell: (a) => <strong>{a.action}</strong> },
  { head: 'When', cell: (a) => dateTime(a.createdAt) },
  { head: 'Admin', cell: (a) => a.adminUsername },
  {
    head: 'Record',
    cell: (a) => (
      <>
        {a.entity}
        <small>{a.entityId}</small>
        {a.details &&
          Object.entries(a.details).map(([k, val]) => (
            <small key={k}>
              {k}: {typeof val === 'object' ? JSON.stringify(val) : String(val)}
            </small>
          ))}
      </>
    ),
  },
];

export function ActivityPage() {
  const list = useAdminList<AuditEntry>('audit', '/audit-log', {}, 50);
  return (
    <>
      <PageTitle title="Activity Log" />
      <ListPanel list={list} columns={ACTIVITY_COLUMNS} empty="No activity found.">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Action or admin" />
      </ListPanel>
    </>
  );
}

// ---- Own password --------------------------------------------------------------------------------------------

export function AccountPage() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (next !== confirm) return setErrors({ confirm: 'Passwords do not match' });
    setBusy(true);
    setErrors({});
    try {
      await adminApi.post('/account/password', { currentPassword: current, newPassword: next });
      toast('Password changed');
      setCurrent('');
      setNext('');
      setConfirm('');
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageTitle title="My Password" />
      <form className="admin-panel narrow" onSubmit={save}>
        <Field label="Current password" error={errors.currentPassword}>
          <PasswordInput autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <Field label="New password" error={errors.newPassword}>
          <PasswordInput autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        <Field label="Confirm new password" error={errors.confirm}>
          <PasswordInput autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <button className="btn btn-admin" disabled={busy}>
          Change password
        </button>
      </form>
    </>
  );
}

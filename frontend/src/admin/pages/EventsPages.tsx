import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { BOOKING_STATUSES, EVENT_CATEGORIES } from '@shared/constants';
import type { Paginated } from '@shared/types/api';
import type { AdminBooking, AdminEvent } from '@shared/types/admin';
import type { BookingStatus } from '@shared/types/catalog';
import { hasPassed } from '@shared/utils/dates';
import { dateTime } from '@/utils/format';
import { adminApi, toFormData } from '../api';
import { Check, Field, fieldErrors, FormActions, FormErrors, FormSection, ImageInput, rupeesInput } from '../form';
import { LangTabs, useLangTexts } from '../LangTexts';
import { RichTextInput } from '../RichTextInput';
import { DownloadList } from '../DownloadList';
import { KeyFigures } from '../KeyFigures';
import { FilterSelect, ListPanel, SearchBox, StatusFilter, useAdminList, useEditing, useLinkedStatus, type Column } from '../table';
import { TopicPicker } from '../TopicPicker';
import { AdminModal, confirmAction, DeleteButton, errorMessage, money, PageTitle, StatusBadge, toast, TransactionId } from '../ui';
import { UpiFields, useUpiFields } from '../UpiFields';

const CATEGORY = { retreat: 'Retreat Program', seminar: 'Seminar & Workshop', online: 'Online Class' } as const;

export function EventsPage() {
  const [category, setCategory] = useState('');
  const list = useAdminList<AdminEvent>('events', '/events', { category: category || undefined });
  const [editing, setEditing] = useEditing<AdminEvent>();
  const qc = useQueryClient();

  async function remove(e: AdminEvent) {
    if (!(await confirmAction('Delete this programme?', `"${e.title}" will be removed permanently.`, 'Delete', true))) return;
    try {
      await adminApi.del(`/events/${e.id}`);
      toast('Programme deleted');
      await qc.invalidateQueries({ queryKey: ['admin', 'events'] });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  const columns: Column<AdminEvent>[] = [
    {
      head: 'Title',
      kind: 'lead',
      cell: (e) => (
        <>
          <strong>{e.title}</strong>
          {e.location && <small>{e.location}</small>}
          {e.upiId && <small>Pays to {e.upiId}</small>}
        </>
      ),
    },
    { head: 'Category', cell: (e) => CATEGORY[e.category] },
    {
      head: 'Date and time',
      cell: (e) => (
        <>
          {e.dateText || '—'}
          {e.timeText && <small>{e.timeText}</small>}
        </>
      ),
    },
    { head: 'Price', kind: 'num', cell: (e) => (e.price > 0 ? money(e.price) : 'Free') },
    { head: 'Bookings', kind: 'num', cell: (e) => e.bookings },
    {
      head: 'Status',
      cell: (e) => (
        <>
          <StatusBadge status={e.isPublished ? 'published' : 'draft'} />
          {e.isPublished && hasPassed(e.startDate) && <small className="missing">Date passed: not shown on the website</small>}
        </>
      ),
    },
    {
      head: 'Actions',
      kind: 'actions',
      cell: (e) => (
        <>
          <button className="btn btn-sm btn-row" onClick={() => setEditing(e)}>
            Edit
          </button>
          <DeleteButton name={e.title} onClick={() => void remove(e)} />
        </>
      ),
    },
  ];

  return (
    <>
      <PageTitle title="Programmes (Events)">
        <button className="btn btn-admin" onClick={() => setEditing('new')}>
          Add programme
        </button>
      </PageTitle>
      <KeyFigures
        of={({ events: e, bookings: b }) => [
          { label: 'upcoming', value: e.upcoming },
          { label: 'at any time', value: e.anytime },
          { label: 'over', value: e.past },
          { label: e.hidden === 1 ? 'draft' : 'drafts', value: e.hidden },
          { label: b.waiting === 1 ? 'booking to confirm' : 'bookings to confirm', value: b.waiting, wait: b.waiting > 0, to: '/admin/bookings', state: { status: 'pending' } },
        ]}
      />
      <ListPanel list={list} columns={columns} empty="No programmes found.">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Title or location" />
        <FilterSelect
          value={category}
          onChange={(v) => {
            setCategory(v);
            list.setPage(1);
          }}
          options={EVENT_CATEGORIES.map((c) => ({ value: c, label: CATEGORY[c] }))}
          all="All categories"
        />
      </ListPanel>
      {editing && <EventForm event={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/** Fields that show their error next to the input; any other error is listed above the form. */
const EVENT_INLINE = ['title', 'badge', 'startDate', 'dateText', 'timeText', 'durationText', 'location', 'price', 'capacity', 'image', 'enrolledCount', 'rating', 'sortOrder', 'upiId', 'qrImage', 'slug', 'details', 'topicIds', 'joinUrl'];

function EventForm({ event, onClose }: { event: AdminEvent | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState({
    slug: event?.slug ?? '',
    joinUrl: event?.joinUrl ?? '',
    category: event?.category ?? 'retreat',
    startDate: event?.startDate ? event.startDate.slice(0, 10) : '',
    price: rupeesInput(event?.price),
    capacity: event?.capacity != null ? String(event.capacity) : '',
    enrolledCount: String(event?.enrolledCount ?? 0),
    rating: event?.rating != null ? String(event.rating) : '',
    ctaLabel: event?.ctaLabel ?? 'Book Now',
    isPublished: event?.isPublished ?? true,
    sortOrder: String(event?.sortOrder ?? 0),
  });
  const [image, setImage] = useState<File | null>(null);
  const tx = useLangTexts(
    {
      title: event?.title ?? '',
      description: event?.description ?? '',
      details: event?.details ?? '',
      badge: event?.badge ?? '',
      dateText: event?.dateText ?? '',
      timeText: event?.timeText ?? '',
      durationText: event?.durationText ?? '',
      location: event?.location ?? '',
    },
    event?.i18n,
  );
  const [topicIds, setTopicIds] = useState(event?.topicIds ?? []);
  const upi = useUpiFields(event);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setV((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));

  async function save() {
    if (!(await upi.confirm(tx.title))) return;
    setBusy(true);
    setErrors({});
    try {
      const data = toFormData({ ...v, ...tx.base, i18n: tx.i18n, topicIds, ...upi.values }, { image, ...upi.files });
      if (event) await adminApi.form('patch', `/events/${event.id}`, data);
      else await adminApi.form('post', '/events', data);
      toast('Programme saved');
      await qc.invalidateQueries({ queryKey: ['admin', 'events'] });
      await qc.invalidateQueries({ queryKey: ['events'] });
      onClose();
    } catch (e) {
      setErrors(fieldErrors(e));
      toast(errorMessage(e), 'error');
      setBusy(false);
    }
  }

  return (
    <AdminModal
      title={event ? `Edit: ${event.title}` : 'Add programme'}
      onClose={onClose}
      size="xl"
      footer={<FormActions save="Save programme" busy={busy} onCancel={onClose} onSave={save} />}
    >
      <LangTabs texts={tx} />
      <FormErrors errors={errors} shown={EVENT_INLINE} labels={{ description: 'Description', ctaLabel: 'Button', category: 'Category' }} />
      <FormSection title="The programme">
        <Field className="col-md-8" label="Title" required bilingual error={errors.title}>
          <input className="form-control" {...tx.input('title')} />
        </Field>
        <Field className="col-md-4" label="Category" required>
          <select className="form-select" value={v.category} onChange={set('category')}>
            {EVENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY[c]}
              </option>
            ))}
          </select>
        </Field>
        <Field className="col-12" label="Short description" bilingual hint="Shown on the card and at the top of the programme's page.">
          <textarea className="form-control" rows={2} {...tx.input('description')} />
        </Field>
        <Field className="col-12" group label="Full description" bilingual error={errors.details}>
          <RichTextInput aria-label="Full description" rows={8} {...tx.input('details', 'Daily plan, what to bring, who it is for…')} />
        </Field>
        <div className="col-12">
          <ImageInput label="Image" current={event?.image} file={image} onFile={setImage} error={errors.image} />
        </div>
      </FormSection>
      <FormSection title="When and where">
        <Field
          className="col-md-6"
          label="Start date"
          hint={'Can be booked until the end of this day. Leave empty for "anytime" programmes.'}
          error={errors.startDate}
        >
          <input type="date" className="form-control" value={v.startDate} onChange={set('startDate')} />
        </Field>
        <Field className="col-md-6" label="Date text (shown)" bilingual error={errors.dateText}>
          <input className="form-control" {...tx.input('dateText', 'October 15, 2026 / Online - Anytime')} />
        </Field>
        <Field className="col-md-6" label="Time text" bilingual error={errors.timeText}>
          <input className="form-control" {...tx.input('timeText', '9:00 AM - 5:00 PM / Flexible')} />
        </Field>
        <Field className="col-md-6" label="Duration" bilingual error={errors.durationText}>
          <input className="form-control" {...tx.input('durationText', '3 Days')} />
        </Field>
        <Field className="col-12" label="Location" bilingual error={errors.location}>
          <input className="form-control" {...tx.input('location')} />
        </Field>
        <Field
          className="col-12"
          label="Private joining link"
          hint="Only people with a confirmed booking get it: in the confirmation email and on the programme's page."
          error={errors.joinUrl}
        >
          <input className="form-control" value={v.joinUrl} onChange={set('joinUrl')} placeholder="https://… (Zoom, Google Meet, WhatsApp group)" autoComplete="off" />
        </Field>
      </FormSection>
      <FormSection title="Price and seats">
        <Field className="col-sm-6" label="Price (₹)" required hint="0 = free: no payment, booked at once." error={errors.price}>
          <input className="form-control" inputMode="decimal" value={v.price} onChange={set('price')} />
        </Field>
        <Field className="col-sm-6" label="Capacity" hint="Seats. Empty = no limit." error={errors.capacity}>
          <input className="form-control" inputMode="numeric" value={v.capacity} onChange={set('capacity')} />
        </Field>
      </FormSection>
      <UpiFields upi={upi} errors={errors} />
      <FormSection title="On the website">
        <Field className="col-12" group label="Shown on these Darshan and Health pages" error={errors.topicIds}>
          <TopicPicker value={topicIds} onChange={setTopicIds} />
        </Field>
        <Field className="col-12" label="URL slug" hint={`Address of the page: /programs/${v.slug || '…'}`} error={errors.slug}>
          <input className="form-control" value={v.slug} onChange={set('slug')} placeholder="auto from title" />
        </Field>
        <Field className="col-sm-6 col-lg-4" label="Badge" bilingual error={errors.badge}>
          <input className="form-control" {...tx.input('badge', 'Featured, Popular, New…')} />
        </Field>
        <Field className="col-sm-6 col-lg-4" label="Button">
          <select className="form-select" value={v.ctaLabel} onChange={set('ctaLabel')}>
            <option>Book Now</option>
            <option>Enroll Now</option>
          </select>
        </Field>
        <Field className="col-sm-6 col-lg-4" label="Sort order" error={errors.sortOrder}>
          <input className="form-control" inputMode="numeric" value={v.sortOrder} onChange={set('sortOrder')} />
        </Field>
        <Field className="col-sm-6 col-lg-4" label="Enrolled" error={errors.enrolledCount}>
          <input className="form-control" inputMode="numeric" value={v.enrolledCount} onChange={set('enrolledCount')} />
        </Field>
        <Field className="col-sm-6 col-lg-4" label="Rating" error={errors.rating}>
          <input className="form-control" inputMode="decimal" value={v.rating} onChange={set('rating')} />
        </Field>
        <Check className="col-12" label="Published (shown on the Programmes page)" checked={v.isPublished} onChange={set('isPublished')} />
      </FormSection>
    </AdminModal>
  );
}

export function BookingsPage() {
  const [eventId, setEventId] = useState('');
  const list = useAdminList<AdminBooking>('bookings', '/event-bookings', { eventId: eventId || undefined }, 25, useLinkedStatus(BOOKING_STATUSES));
  const { data: events } = useQuery({
    queryKey: ['admin', 'events', 'all'],
    queryFn: () => adminApi.list<AdminEvent>('/events', { pageSize: 200 }),
  });
  const qc = useQueryClient();

  async function setStatus(b: AdminBooking, status: BookingStatus) {
    const verb = status === 'confirmed' ? 'Confirm' : status === 'cancelled' ? 'Cancel' : 'Reset';
    if (!(await confirmAction(`${verb} this booking?`, `${b.name}, ${b.eventTitle}. The guest is emailed.`, verb, status === 'cancelled'))) return;
    try {
      await adminApi.patch(`/event-bookings/${b.id}`, { status });
      toast('Booking updated');
      await qc.invalidateQueries({ queryKey: ['admin'] });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  const columns: Column<AdminBooking>[] = [
    {
      head: 'Guest',
      kind: 'lead',
      cell: (b) => (
        <>
          <strong>{b.name}</strong>
          <small>{b.phone}</small>
          <small>{b.email}</small>
        </>
      ),
    },
    { head: 'Received', cell: (b) => dateTime(b.createdAt) },
    { head: 'Programme', cell: (b) => b.eventTitle },
    { head: 'Amount', kind: 'num', cell: (b) => (b.upiTransactionId ? money(b.amount) : 'Free') },
    {
      head: 'Transaction (UTR)',
      cell: (b) => (
        <>
          {b.upiTransactionId ? <TransactionId value={b.upiTransactionId} /> : '—'}
          {b.paidToUpiId && <small>to {b.paidToUpiId}</small>}
        </>
      ),
    },
    { head: 'Status', cell: (b) => <StatusBadge status={b.status} /> },
    {
      head: 'Actions',
      kind: 'actions',
      cell: (b) => (
        <>
          {b.status !== 'confirmed' && (
            <button className={`btn btn-sm ${b.status === 'pending' ? 'btn-admin' : 'btn-row'}`} onClick={() => void setStatus(b, 'confirmed')}>
              Confirm
            </button>
          )}
          {b.status !== 'cancelled' && (
            <button className="btn btn-sm btn-row is-danger" onClick={() => void setStatus(b, 'cancelled')}>
              Cancel
            </button>
          )}
        </>
      ),
    },
  ];

  return (
    <>
      <PageTitle title="Event Bookings">
        <DownloadList kind="bookings" list={list} filters={{ eventId: eventId || undefined }} />
      </PageTitle>
      <KeyFigures
        of={({ bookings: b }) => [
          { label: 'to confirm', value: b.waiting, wait: b.waiting > 0, status: 'pending' },
          { label: 'confirmed', value: b.confirmed, status: 'confirmed' },
          { label: 'received in 30 days', value: money(b.received30) },
        ]}
        list={list}
      />
      <ListPanel list={list} columns={columns} empty="No bookings found.">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Name, email, phone or UTR" />
        <StatusFilter value={list.status} onChange={list.setStatus} options={BOOKING_STATUSES} />
        <FilterSelect
          value={eventId}
          onChange={(v) => {
            setEventId(v);
            list.setPage(1);
          }}
          options={((events as Paginated<AdminEvent> | undefined)?.data ?? []).map((e) => ({ value: e.id, label: e.title }))}
          all="All programmes"
        />
      </ListPanel>
    </>
  );
}

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { CONSULTATION_STATUSES, DOCTOR_CATEGORIES, PREFERRED_TIME_LABELS } from '@shared/constants';
import type { AdminConsultation, AdminDoctor } from '@shared/types/admin';
import type { ConsultationStatus, DoctorCategory } from '@shared/types/catalog';
import type { Lang } from '@shared/utils/i18n';
import { DoctorPhoto } from '@/components/common/DoctorPhoto';
import { dateTime, longDate } from '@/utils/format';
import { adminApi, toFormData } from '../api';
import { Check, Field, fieldErrors, FormActions, FormErrors, FormSection, ImageInput, rupeesInput } from '../form';
import { LangTabs, useLangTexts } from '../LangTexts';
import { DownloadList } from '../DownloadList';
import { KeyFigures } from '../KeyFigures';
import { FilterSelect, ListPanel, SearchBox, StatusFilter, useAdminList, useEditing, useLinkedStatus, type Column } from '../table';
import { TopicPicker } from '../TopicPicker';
import { AdminModal, capitalize, confirmAction, DeleteButton, errorMessage, Facts, money, PageTitle, StatusBadge, toast } from '../ui';

const CATEGORY_LABEL: Record<DoctorCategory, string> = { physical: 'Physical Health', mental: 'Mental Health', chronical: 'Chronic Disease' };

export function DoctorsPage() {
  const [category, setCategory] = useState('');
  const list = useAdminList<AdminDoctor>('doctors', '/doctors', { category: category || undefined });
  const [editing, setEditing] = useEditing<AdminDoctor>();
  const qc = useQueryClient();

  async function remove(d: AdminDoctor) {
    if (!(await confirmAction('Delete this doctor?', `Dr. ${d.name} will be removed permanently.`, 'Delete', true))) return;
    try {
      await adminApi.del(`/doctors/${d.id}`);
      toast('Doctor deleted');
      await qc.invalidateQueries({ queryKey: ['admin', 'doctors'] });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  const columns: Column<AdminDoctor>[] = [
    {
      head: 'Photo',
      kind: 'thumb',
      cell: (d) => (
        <span className="admin-thumb">
          <DoctorPhoto src={d.photo} alt="" />
        </span>
      ),
    },
    {
      head: 'Name',
      kind: 'lead',
      cell: (d) => (
        <>
          <strong>Dr. {d.name}</strong>
          <small>
            {[d.experienceYears != null && `${d.experienceYears} years`, d.legacyIds.length > 0 && `old ids ${d.legacyIds.join(', ')}`].filter(Boolean).join(', ')}
          </small>
        </>
      ),
    },
    { head: 'Categories', cell: (d) => d.categories.map((c) => CATEGORY_LABEL[c.category]).join(', ') || '—' },
    { head: 'Qualification', cell: (d) => d.qualification || '—' },
    { head: 'Fee', kind: 'num', cell: (d) => money(d.fee) },
    { head: 'CV', cell: (d) => (d.hasCv ? 'Uploaded' : '—') },
    { head: 'Status', cell: (d) => <StatusBadge status={d.isActive ? 'active' : 'inactive'} /> },
    {
      head: 'Actions',
      kind: 'actions',
      cell: (d) => (
        <>
          <button className="btn btn-sm btn-row" onClick={() => setEditing(d)}>
            Edit
          </button>
          <DeleteButton name={`Dr. ${d.name}`} onClick={() => void remove(d)} />
        </>
      ),
    },
  ];

  return (
    <>
      <PageTitle title="Doctors">
        <button className="btn btn-admin" onClick={() => setEditing('new')}>
          Add doctor
        </button>
      </PageTitle>
      <ListPanel list={list} columns={columns} empty="No doctors found.">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Name, qualification or disease" />
        <FilterSelect
          value={category}
          onChange={(v) => {
            setCategory(v);
            list.setPage(1);
          }}
          options={DOCTOR_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))}
          all="All categories"
        />
      </ListPanel>
      {editing && <DoctorForm doctor={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/** Fields that show their error next to the input; any other error is listed above the form. */
const DOCTOR_INLINE = ['name', 'qualification', 'experienceYears', 'fee', 'categories', 'photo', 'cv', 'rating', 'availabilityText', 'sortOrder', 'topicIds'];

function DoctorForm({ doctor, onClose }: { doctor: AdminDoctor | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState({
    slug: doctor?.slug ?? '',
    experienceYears: doctor?.experienceYears != null ? String(doctor.experienceYears) : '',
    fee: rupeesInput(doctor?.fee),
    rating: doctor?.rating != null ? String(doctor.rating) : '',
    isVerified: doctor?.isVerified ?? false,
    isActive: doctor?.isActive ?? true,
    sortOrder: String(doctor?.sortOrder ?? 0),
  });
  const tx = useLangTexts({ name: doctor?.name ?? '', qualification: doctor?.qualification ?? '', bio: doctor?.bio ?? '', availabilityText: doctor?.availabilityText ?? '' }, doctor?.i18n);
  const [cats, setCats] = useState<DoctorCategory[]>(() => (doctor?.categories ?? []).map((c) => c.category));
  // Diseases per category, as one more set of texts that follows the same language tab.
  const saved = (l: Lang) => Object.fromEntries((doctor?.categories ?? []).map((c) => [c.category, c.i18n?.[l]?.specialisations ?? '']).filter(([, v]) => v));
  const diseases = useLangTexts<DoctorCategory>(
    Object.fromEntries(DOCTOR_CATEGORIES.map((c) => [c, doctor?.categories.find((x) => x.category === c)?.specialisations ?? ''])) as Record<DoctorCategory, string>,
    { hi: saved('hi'), en: saved('en') },
    tx.lang,
  );
  const tabs = { ...tx, setLang: (l: Lang) => (tx.setLang(l), diseases.setLang(l)) };
  const [photo, setPhoto] = useState<File | null>(null);
  const [cv, setCv] = useState<File | null>(null);
  const [removeCv, setRemoveCv] = useState(false);
  const [topicIds, setTopicIds] = useState(doctor?.topicIds ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setV((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));

  async function save() {
    setBusy(true);
    setErrors({});
    const text = (l: Lang, c: DoctorCategory) => (diseases.i18n[l]?.[c] ? { [l]: { specialisations: diseases.i18n[l][c] } } : {});
    const categories = DOCTOR_CATEGORIES.filter((c) => cats.includes(c)).map((c) => ({ category: c, specialisations: diseases.base[c], i18n: { ...text('hi', c), ...text('en', c) } }));
    try {
      const data = toFormData({ ...v, ...tx.base, i18n: tx.i18n, categories: JSON.stringify(categories), topicIds, removeCv }, { photo, cv });
      if (doctor) await adminApi.form('patch', `/doctors/${doctor.id}`, data);
      else await adminApi.form('post', '/doctors', data);
      toast('Doctor saved');
      await qc.invalidateQueries({ queryKey: ['admin', 'doctors'] });
      await qc.invalidateQueries({ queryKey: ['doctors'] });
      onClose();
    } catch (e) {
      setErrors(fieldErrors(e));
      toast(errorMessage(e), 'error');
      setBusy(false);
    }
  }

  return (
    <AdminModal
      title={doctor ? `Edit: Dr. ${doctor.name}` : 'Add doctor'}
      onClose={onClose}
      size="xl"
      footer={<FormActions save="Save doctor" busy={busy} onCancel={onClose} onSave={save} />}
    >
      <LangTabs texts={tabs} />
      <FormErrors errors={errors} shown={DOCTOR_INLINE} labels={{ bio: 'About the doctor', slug: 'URL slug' }} />
      <FormSection title="The doctor">
        <Field className="col-md-6" label="Name" required bilingual hint={'Without "Dr."'} error={errors.name}>
          <input className="form-control" {...tx.input('name')} />
        </Field>
        <Field className="col-md-6" label="Qualification" bilingual error={errors.qualification}>
          <input className="form-control" {...tx.input('qualification', 'BNYS, BHMS…')} />
        </Field>
        <Field className="col-sm-6" label="Experience (years)" error={errors.experienceYears}>
          <input className="form-control" inputMode="numeric" value={v.experienceYears} onChange={set('experienceYears')} />
        </Field>
        <Field className="col-sm-6" label="Fee (₹)" required error={errors.fee}>
          <input className="form-control" inputMode="decimal" value={v.fee} onChange={set('fee')} />
        </Field>
        <Field className="col-12" label="About the doctor" bilingual>
          <textarea className="form-control" rows={4} {...tx.input('bio')} />
        </Field>
      </FormSection>
      <FormSection title="What they treat">
        <Field className="col-12" group label="Categories and diseases treated" required bilingual error={errors.categories}>
          {DOCTOR_CATEGORIES.map((c) => (
            <div key={c} className="pick-box">
              <Check label={CATEGORY_LABEL[c]} checked={cats.includes(c)} onChange={(e) => setCats((s) => (e.target.checked ? [...s, c] : s.filter((x) => x !== c)))} />
              {cats.includes(c) && (
                <textarea
                  className="form-control"
                  rows={2}
                  aria-label={`${CATEGORY_LABEL[c]}: diseases treated`}
                  {...diseases.input(c, "Diseases shown on the doctor's card in this category")}
                />
              )}
            </div>
          ))}
        </Field>
        <Field className="col-12" group label="Shown on these Health pages" error={errors.topicIds}>
          <TopicPicker value={topicIds} onChange={setTopicIds} sections={['health']} />
        </Field>
      </FormSection>
      <FormSection title="Files">
        <div className="col-md-6">
          <ImageInput label="Photo" current={doctor?.photo} file={photo} onFile={setPhoto} error={errors.photo} />
        </div>
        <div className="col-md-6">
          <Field label="CV (PDF or Word)" hint={doctor?.hasCv ? 'One is uploaded; choose a file to replace it.' : undefined} error={errors.cv}>
            <input type="file" className="form-control" accept=".pdf,.doc,.docx" onChange={(e) => setCv(e.target.files?.[0] ?? null)} />
          </Field>
          {doctor?.hasCv && <Check className="mt-2" label="Remove the current CV" checked={removeCv} onChange={(e) => setRemoveCv(e.target.checked)} />}
        </div>
      </FormSection>
      <FormSection title="On the website">
        <Field className="col-md-6" label="Availability badge" bilingual error={errors.availabilityText}>
          <input className="form-control" {...tx.input('availabilityText')} />
        </Field>
        <Field className="col-sm-6 col-md-3" label="Rating" error={errors.rating}>
          <input className="form-control" inputMode="decimal" value={v.rating} onChange={set('rating')} placeholder="hidden if empty" />
        </Field>
        <Field className="col-sm-6 col-md-3" label="Sort order" error={errors.sortOrder}>
          <input className="form-control" inputMode="numeric" value={v.sortOrder} onChange={set('sortOrder')} />
        </Field>
        <Check className="col-12" label={'"Verified" badge'} checked={v.isVerified} onChange={set('isVerified')} />
        <Check className="col-12" label="Active (listed on Health page)" checked={v.isActive} onChange={set('isActive')} />
      </FormSection>
    </AdminModal>
  );
}

export function ConsultationsPage() {
  const list = useAdminList<AdminConsultation>('consultations', '/consultations', {}, 25, useLinkedStatus(CONSULTATION_STATUSES));
  const [open, setOpen] = useState<AdminConsultation | null>(null);

  const columns: Column<AdminConsultation>[] = [
    {
      head: 'Patient',
      kind: 'lead',
      cell: (c) => (
        <>
          <strong>
            {c.patientName}, {c.patientAge}
          </strong>
          <small>{c.patientPhone}</small>
        </>
      ),
    },
    { head: 'Received', cell: (c) => dateTime(c.createdAt) },
    { head: 'Doctor', cell: (c) => `Dr. ${c.doctorName}` },
    { head: 'Issue', cell: (c) => c.medicalIssue },
    {
      head: 'Preferred',
      cell: (c) => (
        <>
          {longDate(c.appointmentDate)}
          <small>{PREFERRED_TIME_LABELS[c.preferredTime]}</small>
        </>
      ),
    },
    { head: 'Status', cell: (c) => <StatusBadge status={c.status} /> },
    {
      head: 'Actions',
      kind: 'actions',
      cell: (c) => (
        <button className={`btn btn-sm ${c.status === 'pending' ? 'btn-admin' : 'btn-row'}`} onClick={() => setOpen(c)}>
          Open
        </button>
      ),
    },
  ];

  return (
    <>
      <PageTitle title="Consultation Requests">
        <DownloadList kind="consultations" list={list} />
      </PageTitle>
      <KeyFigures
        of={({ consultations: c }) => [
          { label: 'to answer', value: c.waiting, wait: c.waiting > 0, status: 'pending' },
          { label: 'confirmed', value: c.confirmed, status: 'confirmed' },
          { label: 'in total', value: c.total, status: '' },
        ]}
        list={list}
      />
      <ListPanel list={list} columns={columns} empty="No consultation requests found.">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Patient, phone or issue" />
        <StatusFilter value={list.status} onChange={list.setStatus} options={CONSULTATION_STATUSES} />
      </ListPanel>
      {open && <ConsultationModal c={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function ConsultationModal({ c, onClose }: { c: AdminConsultation; onClose: () => void }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<ConsultationStatus>(c.status);
  const [notes, setNotes] = useState(c.adminNotes ?? '');
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await adminApi.patch(`/consultations/${c.id}`, { status, adminNotes: notes, notify });
      toast('Consultation updated');
      await qc.invalidateQueries({ queryKey: ['admin'] });
      onClose();
    } catch (err) {
      toast(errorMessage(err), 'error');
      setBusy(false);
    }
  }

  return (
    <AdminModal
      title={`Consultation with Dr. ${c.doctorName}`}
      onClose={onClose}
      footer={
        <>
          <a className="btn btn-row me-auto" href={`mailto:${c.patientEmail}`}>
            Email patient
          </a>
          <FormActions save="Save consultation" busy={busy} onCancel={onClose} onSave={save} />
        </>
      }
    >
      <Facts
        items={[
          ['Patient', `${c.patientName} (${c.patientAge} years)`],
          [
            'Contact',
            <>
              <a href={`tel:${c.patientPhone}`}>{c.patientPhone}</a>
              <small>
                <a href={`mailto:${c.patientEmail}`}>{c.patientEmail}</a>
              </small>
            </>,
          ],
          ['Issue', c.medicalIssue],
          ['Preferred', `${longDate(c.appointmentDate)}, ${PREFERRED_TIME_LABELS[c.preferredTime]}`],
          ['Symptoms', <span className="pre-line">{c.symptoms}</span>],
          ['Notes', c.additionalNotes && <span className="pre-line">{c.additionalNotes}</span>],
          ['Account', c.user && `${c.user.name} (${c.user.email})`],
        ]}
      />
      <div className="answer row g-3">
        <Field className="col-md-4" label="Status">
          <select className="form-select" value={status} onChange={(e) => setStatus(e.target.value as ConsultationStatus)}>
            {CONSULTATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {capitalize(s)}
              </option>
            ))}
          </select>
        </Field>
        <Field className="col-md-8" label="Internal notes">
          <textarea className="form-control" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <Check className="col-12" label="Email the patient about the new status" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
      </div>
    </AdminModal>
  );
}

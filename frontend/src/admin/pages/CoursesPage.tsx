import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { COURSE_TYPES, LESSON_KINDS } from '@shared/constants';
import type { AdminCourse, AdminVideo } from '@shared/types/admin';
import type { CourseType, LessonKind } from '@shared/types/course';
import { LESSON_ICON } from '@/components/courses/LessonList';
import { duration } from '@/utils/format';
import { adminApi, toFormData } from '../api';
import { BookPicker } from '../BookPicker';
import { Check, Field, fieldErrors, FormActions, FormErrors, FormSection, ImageInput, rupeesInput } from '../form';
import { LangTabs, useLangTexts } from '../LangTexts';
import { RichTextInput } from '../RichTextInput';
import { KeyFigures } from '../KeyFigures';
import { NATURE_LABEL, NaturePicker } from '../NaturePicker';
import { DataTable, ListPanel, SearchBox, StatusFilter, useAdminList, useEditing, type Column } from '../table';
import { TopicPicker } from '../TopicPicker';
import { AdminModal, confirmAction, DeleteButton, errorMessage, Loading, money, PageTitle, QueryError, StatusBadge, toast } from '../ui';
import { UpiFields, useUpiFields } from '../UpiFields';

const TYPE_LABEL: Record<CourseType, string> = { video: 'Video course', book: 'Book-based course', content: 'Content-based course (texts and PDFs)' };
const KIND_LABEL: Record<LessonKind, string> = { video: 'Video', text: 'Text', pdf: 'PDF' };

export default function CoursesPage() {
  const list = useAdminList<AdminCourse>('courses', '/courses');
  const [editing, setEditing] = useEditing<AdminCourse>();
  const qc = useQueryClient();

  async function remove(c: AdminCourse) {
    if (!(await confirmAction('Delete this course?', `"${c.title}" and its lessons will be removed permanently.`, 'Delete', true))) return;
    try {
      await adminApi.del(`/courses/${c.id}`);
      toast('Course deleted');
      await qc.invalidateQueries({ queryKey: ['admin', 'courses'] });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  const columns: Column<AdminCourse>[] = [
    { head: 'Image', kind: 'thumb', cell: (c) => <img src={c.image} alt="" className="admin-thumb" /> },
    {
      head: 'Title',
      kind: 'lead',
      cell: (c) => (
        <>
          <strong>{c.title}</strong>
          {c.type !== 'video' && <small>{TYPE_LABEL[c.type].split(' (')[0]}</small>}
          <small>
            /courses/{c.slug}
            {c.legacyId ? ` (old id ${c.legacyId})` : ''}
          </small>
          {c.upiId && <small>Pays to {c.upiId}</small>}
        </>
      ),
    },
    {
      head: 'Price',
      kind: 'num',
      cell: (c) => (
        <>
          {money(c.price)}
          <small>{c.discountPercent}% off shown</small>
        </>
      ),
    },
    { head: 'Lessons', kind: 'num', cell: (c) => c.videoCount },
    { head: 'Students', kind: 'num', cell: (c) => c.students },
    { head: 'Popular #', kind: 'num', cell: (c) => c.popularRank ?? '—' },
    { head: 'Status', cell: (c) => <StatusBadge status={c.isPublished ? 'published' : 'draft'} /> },
    {
      head: 'Actions',
      kind: 'actions',
      cell: (c) => (
        <>
          <Link to={`/admin/courses/${c.id}/videos`} className="btn btn-sm btn-row">
            Lessons
          </Link>
          <button className="btn btn-sm btn-row" onClick={() => setEditing(c)}>
            Edit
          </button>
          <DeleteButton name={c.title} onClick={() => void remove(c)} />
        </>
      ),
    },
  ];

  return (
    <>
      <PageTitle title="Courses">
        <button className="btn btn-admin" onClick={() => setEditing('new')}>
          Add course
        </button>
      </PageTitle>
      <KeyFigures
        of={({ courses: c, access: a }) => [
          { label: 'on the site', value: c.published, status: 'published' },
          { label: c.hidden === 1 ? 'draft' : 'drafts', value: c.hidden, status: 'draft' },
          { label: c.lessons === 1 ? 'lesson' : 'lessons', value: c.lessons },
          { label: 'on the site without lessons', value: c.withoutLessons, bad: c.withoutLessons > 0 },
          { label: 'customers’ access ends within 30 days', value: a.endingSoon, to: '/admin/access', state: { status: 'ending' } },
        ]}
        list={list}
      />
      <ListPanel list={list} columns={columns} empty="No courses found.">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Course title" />
        <StatusFilter value={list.status} onChange={list.setStatus} options={['published', 'draft']} />
      </ListPanel>
      {editing && <CourseForm course={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/** Fields that show their error next to the input; any other error is listed above the form. */
const COURSE_INLINE = ['title', 'slug', 'type', 'bookIds', 'topicIds', 'price', 'discountPercent', 'level', 'popularRank', 'image', 'sortOrder', 'upiId', 'qrImage'];

function CourseForm({ course, onClose }: { course: AdminCourse | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState({
    slug: course?.slug ?? '',
    type: course?.type ?? ('video' as CourseType),
    price: rupeesInput(course?.price),
    discountPercent: String(course?.discountPercent ?? 0),
    hasCertificate: course?.hasCertificate ?? false,
    popularRank: course?.popularRank != null ? String(course.popularRank) : '',
    isPublished: course?.isPublished ?? true,
    sortOrder: String(course?.sortOrder ?? 0),
  });
  const [image, setImage] = useState<File | null>(null);
  const tx = useLangTexts({ title: course?.title ?? '', description: course?.description ?? '', level: course?.level ?? '' }, course?.i18n);
  const upi = useUpiFields(course);
  const [topicIds, setTopicIds] = useState(course?.topicIds ?? []);
  const [bookIds, setBookIds] = useState(course?.bookIds ?? []);
  const [recommendedFor, setRecommendedFor] = useState(course?.recommendedFor ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setV((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));

  async function save() {
    if (!(await upi.confirm(tx.title))) return;
    setBusy(true);
    setErrors({});
    try {
      const data = toFormData({ ...v, ...tx.base, i18n: tx.i18n, topicIds, bookIds, recommendedFor, ...upi.values }, { image, ...upi.files });
      if (course) await adminApi.form('patch', `/courses/${course.id}`, data);
      else await adminApi.form('post', '/courses', data);
      toast(course ? 'Course saved' : 'Course added');
      await qc.invalidateQueries({ queryKey: ['admin', 'courses'] });
      await qc.invalidateQueries({ queryKey: ['courses'] });
      onClose();
    } catch (e) {
      setErrors(fieldErrors(e));
      toast(errorMessage(e), 'error');
      setBusy(false);
    }
  }

  return (
    <AdminModal
      title={course ? `Edit: ${course.title}` : 'Add course'}
      onClose={onClose}
      size="xl"
      footer={<FormActions save="Save course" busy={busy} onCancel={onClose} onSave={save} />}
    >
      <LangTabs texts={tx} />
      <FormErrors errors={errors} shown={COURSE_INLINE} labels={{ description: 'Description' }} />
      <FormSection title="The course">
        <Field className="col-md-8" label="Title" required bilingual error={errors.title}>
          <input className="form-control" {...tx.input('title')} />
        </Field>
        <Field className="col-md-4" label="Level" bilingual error={errors.level}>
          <input className="form-control" {...tx.input('level')} />
        </Field>
        <Field className="col-12" label="Description" bilingual>
          <textarea className="form-control" rows={7} {...tx.input('description')} />
        </Field>
        <Field
          className="col-12"
          label="Type of course"
          hint="Visitors can filter the Courses page by type. Every type can have video, text and PDF lessons."
          error={errors.type}
        >
          <select className="form-select" value={v.type} onChange={set('type')}>
            {COURSE_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </Field>
        <Field className="col-12" group label="Based on these books" hint="The course page shows them with their awards." error={errors.bookIds}>
          <BookPicker value={bookIds} onChange={setBookIds} />
        </Field>
        <div className="col-12">
          <ImageInput label="Course image" required={!course} current={course?.image} file={image} onFile={setImage} error={errors.image} />
        </div>
        <Check className="col-12" label={'Shows "Certificate"'} checked={v.hasCertificate} onChange={set('hasCertificate')} />
      </FormSection>
      <FormSection title="Price">
        <Field className="col-sm-6" label="Price (₹)" required error={errors.price}>
          <input className="form-control" inputMode="decimal" value={v.price} onChange={set('price')} />
        </Field>
        <Field className="col-sm-6" label="Discount shown (%)" hint="The struck-through price is calculated from it." error={errors.discountPercent}>
          <input className="form-control" inputMode="numeric" value={v.discountPercent} onChange={set('discountPercent')} />
        </Field>
      </FormSection>
      <UpiFields upi={upi} errors={errors} />
      <FormSection title="On the website">
        <Field className="col-12" group label="Shown on these Darshan and Health pages" error={errors.topicIds}>
          <TopicPicker value={topicIds} onChange={setTopicIds} />
        </Field>
        <NaturePicker what="course" value={recommendedFor} onChange={setRecommendedFor} />
        <Field className="col-12" label="URL slug" error={errors.slug}>
          <input className="form-control" value={v.slug} onChange={set('slug')} placeholder="auto from title" />
        </Field>
        <Field className="col-sm-6" label={'Home "Most Popular" position'} error={errors.popularRank}>
          <input className="form-control" inputMode="numeric" value={v.popularRank} onChange={set('popularRank')} placeholder="empty = not listed" />
        </Field>
        <Field className="col-sm-6" label="Sort order" error={errors.sortOrder}>
          <input className="form-control" inputMode="numeric" value={v.sortOrder} onChange={set('sortOrder')} />
        </Field>
        <Check className="col-12" label="Published" checked={v.isPublished} onChange={set('isPublished')} />
      </FormSection>
    </AdminModal>
  );
}

/** Lessons of one course (videos, texts, PDFs): add, edit, reorder, delete. */
export function CourseVideosPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const courseQuery = useQuery({ queryKey: ['admin', 'course', id], queryFn: () => adminApi.get<AdminCourse>(`/courses/${id}`) });
  const course = courseQuery.data;
  const { data: videos, isLoading, error, refetch } = useQuery({ queryKey: ['admin', 'videos', id], queryFn: () => adminApi.get<AdminVideo[]>(`/courses/${id}/videos`) });
  const [editing, setEditing] = useState<AdminVideo | 'new' | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin'] });

  async function move(index: number, delta: number) {
    if (!videos) return;
    const ids = videos.map((v) => v.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(index + delta, 0, moved as string);
    try {
      await adminApi.post(`/courses/${id}/videos/reorder`, { ids });
      await refresh();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  async function remove(v: AdminVideo) {
    if (!(await confirmAction('Delete this lesson?', v.title, 'Delete', true))) return;
    try {
      await adminApi.del(`/videos/${v.id}`);
      toast('Lesson deleted');
      await refresh();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  const columns: Column<AdminVideo>[] = [
    { head: '#', kind: 'num', cell: (_v, i) => i + 1 },
    {
      head: 'Title',
      kind: 'lead',
      cell: (v) => (
        <>
          {v.title}
          {v.recommendedFor.length > 0 && <small>Personality test: {v.recommendedFor.map((n) => NATURE_LABEL[n]).join(', ')}</small>}
        </>
      ),
    },
    {
      head: 'Content',
      cell: (v) => (
        <>
          <i className={`${LESSON_ICON[v.kind]} cell-icon`} aria-hidden="true"></i>
          {v.kind === 'video' ? (
            <a href={`https://www.youtube.com/watch?v=${v.youtubeId}`} target="_blank" rel="noopener">
              {v.youtubeId}
            </a>
          ) : (
            KIND_LABEL[v.kind]
          )}
        </>
      ),
    },
    { head: 'Duration', kind: 'num', cell: (v) => duration(v.durationSec) || '—' },
    { head: 'Access', cell: (v) => <StatusBadge status={v.isFree ? 'free' : 'paid'} tone={v.isFree ? 'move' : 'idle'} /> },
    { head: 'Status', cell: (v) => <StatusBadge status={v.isPublished ? 'published' : 'draft'} /> },
    {
      head: 'Actions',
      kind: 'actions',
      cell: (v, i) => (
        <>
          <button className="btn btn-sm btn-icon" disabled={i === 0} onClick={() => void move(i, -1)} title="Move up" aria-label={`Move ${v.title} up`}>
            <i className="fas fa-arrow-up" aria-hidden="true"></i>
          </button>
          <button
            className="btn btn-sm btn-icon"
            disabled={i === (videos?.length ?? 0) - 1}
            onClick={() => void move(i, 1)}
            title="Move down"
            aria-label={`Move ${v.title} down`}
          >
            <i className="fas fa-arrow-down" aria-hidden="true"></i>
          </button>
          <button className="btn btn-sm btn-row" onClick={() => setEditing(v)}>
            Edit
          </button>
          <DeleteButton name={v.title} onClick={() => void remove(v)} />
        </>
      ),
    },
  ];

  return (
    <>
      <Link to="/admin/courses" className="admin-back">
        All courses
      </Link>
      <PageTitle title={course ? `Lessons: ${course.title}` : 'Lessons'}>
        <button className="btn btn-admin" disabled={!course} onClick={() => setEditing('new')}>
          Add lesson
        </button>
      </PageTitle>
      <p className="admin-lead">Paid lessons are only sent to students who bought the course. Mark a lesson as free to open it for every logged-in visitor.</p>
      {courseQuery.isError && <QueryError error={courseQuery.error} onRetry={() => void courseQuery.refetch()} />}
      {error && <QueryError error={error} onRetry={() => void refetch()} />}
      {isLoading && <Loading />}
      {videos && (
        <section className="admin-panel is-list">
          <DataTable rows={videos} columns={columns} empty="No lessons yet." />
        </section>
      )}
      {editing && <LessonForm courseId={id} lesson={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function LessonForm({ courseId, lesson, onClose }: { courseId: string; lesson: AdminVideo | null; onClose: () => void }) {
  const qc = useQueryClient();
  const tx = useLangTexts({ title: lesson?.title ?? '', body: lesson?.body ?? '' }, lesson?.i18n);
  const [kind, setKind] = useState<LessonKind>(lesson?.kind ?? 'video');
  const [youtube, setYoutube] = useState(lesson?.youtubeId ?? '');
  const [pdf, setPdf] = useState<File | null>(null);
  const [minutes, setMinutes] = useState(lesson?.durationSec != null ? String(Math.round((lesson.durationSec / 60) * 10) / 10) : '');
  const [isFree, setIsFree] = useState(lesson?.isFree ?? false);
  const [isPublished, setIsPublished] = useState(lesson?.isPublished ?? true);
  const [recommendedFor, setRecommendedFor] = useState(lesson?.recommendedFor ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setErrors({});
    // The API keeps only the content of the chosen kind. An empty duration clears it.
    const data = toFormData({ kind, ...tx.base, i18n: tx.i18n, youtube, isFree, isPublished, recommendedFor, durationMinutes: kind === 'video' ? minutes.trim() : '' }, { pdf: kind === 'pdf' ? pdf : null });
    try {
      if (lesson) await adminApi.form('patch', `/videos/${lesson.id}`, data);
      else await adminApi.form('post', `/courses/${courseId}/videos`, data);
      toast('Lesson saved');
      await qc.invalidateQueries({ queryKey: ['admin'] });
      onClose();
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(errorMessage(err), 'error');
      setBusy(false);
    }
  }

  return (
    <AdminModal
      title={lesson ? 'Edit lesson' : 'Add lesson'}
      onClose={onClose}
      footer={<FormActions save="Save lesson" busy={busy} onCancel={onClose} onSave={save} />}
    >
      <LangTabs texts={tx} />
      <FormErrors errors={errors} shown={['title', 'youtube', 'body', 'pdf', 'durationMinutes']} />
      <div className="row g-3">
        <Field className="col-md-8" label="Title" required bilingual error={errors.title}>
          <input className="form-control" {...tx.input('title')} />
        </Field>
        <Field className="col-md-4" label="Kind">
          <select className="form-select" value={kind} onChange={(e) => setKind(e.target.value as LessonKind)}>
            {LESSON_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </Field>
        {kind === 'video' && (
          <>
            <Field className="col-md-8" label="YouTube link or video ID" required error={errors.youtube}>
              <input className="form-control" value={youtube} onChange={(e) => setYoutube(e.target.value)} placeholder="https://youtu.be/… or the 11-character ID" />
            </Field>
            <Field className="col-md-4" label="Duration (minutes)" error={errors.durationMinutes}>
              <input className="form-control" inputMode="decimal" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            </Field>
          </>
        )}
        {kind === 'text' && (
          <Field className="col-12" group label="Text" required bilingual error={errors.body}>
            <RichTextInput aria-label="Text of the lesson" {...tx.input('body')} />
          </Field>
        )}
        {kind === 'pdf' && (
          <Field
            className="col-12"
            label="PDF"
            required
            hint={`Private: only buyers can open it, unless the lesson is free. One file for both languages.${lesson?.hasPdf ? ' One is uploaded; choose a file to replace it.' : ''}`}
            error={errors.pdf}
          >
            <input type="file" className="form-control" accept="application/pdf" onChange={(e) => setPdf(e.target.files?.[0] ?? null)} />
          </Field>
        )}
        <NaturePicker what="lesson" value={recommendedFor} onChange={setRecommendedFor} />
        <Check className="col-12" label="Free preview (open for any logged-in visitor)" checked={isFree} onChange={(e) => setIsFree(e.target.checked)} />
        <Check className="col-12" label="Published" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} />
      </div>
    </AdminModal>
  );
}

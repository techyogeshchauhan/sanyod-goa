import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { COURSE_TYPES, LESSON_KINDS } from '@shared/constants';
import type { AdminCourse, AdminVideo } from '@shared/types/admin';
import type { CourseType, LessonKind } from '@shared/types/course';
import { LESSON_ICON } from '@/components/courses/LessonList';
import { duration, rupees } from '@/utils/format';
import { adminApi, toFormData } from '../api';
import { BookPicker } from '../BookPicker';
import { LangMark, LangTabs, useLangTexts } from '../LangTexts';
import { RichTextInput } from '../RichTextInput';
import { TopicPicker } from '../TopicPicker';
import { UpiFields, useUpiFields } from '../UpiFields';
import {
  AdminModal,
  confirmAction,
  EmptyRow,
  errorMessage,
  fieldErrors,
  FilterSelect,
  FormErrors,
  ImageInput,
  Loading,
  PageTitle,
  Pagination,
  QueryError,
  rupeesInput,
  SearchBox,
  StatusBadge,
  toast,
  useAdminList,
} from '../ui';

const TYPE_LABEL: Record<CourseType, string> = { video: 'Video course', book: 'Book-based course', content: 'Content-based course (texts and PDFs)' };
const KIND_LABEL: Record<LessonKind, string> = { video: 'Video', text: 'Text', pdf: 'PDF' };

export default function CoursesPage() {
  const list = useAdminList<AdminCourse>('courses', '/courses');
  const [editing, setEditing] = useState<AdminCourse | 'new' | null>(null);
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

  return (
    <>
      <PageTitle title="Courses" icon="fas fa-play-circle">
        <button className="btn btn-admin" onClick={() => setEditing('new')}>
          <i className="fas fa-plus"></i> Add Course
        </button>
      </PageTitle>
      <div className="admin-panel">
        <div className="d-flex flex-wrap gap-2 mb-3">
          <SearchBox value={list.q} onChange={list.setQ} placeholder="Course title…" />
          <FilterSelect value={list.status} onChange={list.setStatus} options={['published', 'draft']} all="All" />
        </div>
        {list.isError && <QueryError error={list.error} onRetry={() => void list.refetch()} />}
        {list.isLoading ? (
          <Loading />
        ) : (
          <div className="table-responsive">
            <table className="table table-hover admin-table">
              <thead>
                <tr>
                  <th></th>
                  <th>Title</th>
                  <th>Price</th>
                  <th>Lessons</th>
                  <th>Students</th>
                  <th>Popular #</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {list.data?.data.map((c) => (
                  <tr key={c.id}>
                    <td><img src={c.image} alt="" className="admin-thumb" /></td>
                    <td>
                      <strong>{c.title}</strong>
                      {c.type !== 'video' && <span className="badge bg-secondary ms-2">{TYPE_LABEL[c.type].split(' (')[0]}</span>}
                      <div className="small text-muted">/courses/{c.slug}{c.legacyId ? ` · old id ${c.legacyId}` : ''}</div>
                      {c.upiId && <div className="small text-muted">Pays to {c.upiId}</div>}
                    </td>
                    <td>
                      {rupees(c.price)}
                      <div className="small text-muted">{c.discountPercent}% off shown</div>
                    </td>
                    <td>{c.videoCount}</td>
                    <td>{c.students}</td>
                    <td>{c.popularRank ?? '—'}</td>
                    <td><StatusBadge status={c.isPublished ? 'published' : 'draft'} /></td>
                    <td className="text-end text-nowrap">
                      <Link to={`/admin/courses/${c.id}/videos`} className="btn btn-sm btn-outline-primary me-1">
                        <i className="fas fa-list-ol"></i> Lessons
                      </Link>
                      <button className="btn btn-sm btn-admin me-1" onClick={() => setEditing(c)}>Edit</button>
                      <button className="btn btn-sm btn-outline-danger" onClick={() => remove(c)} title="Delete">
                        <i className="fas fa-trash"></i>
                      </button>
                    </td>
                  </tr>
                ))}
                {list.data?.data.length === 0 && <EmptyRow cols={8} text="No courses yet." />}
              </tbody>
            </table>
          </div>
        )}
        {list.data && <Pagination page={list.page} pageSize={list.pageSize} total={list.data.total} onPage={list.setPage} />}
      </div>
      {editing && <CourseForm course={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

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
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setV((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));
  const err = (k: string) => errors[k] && <div className="invalid-feedback d-block">{errors[k]}</div>;

  async function save() {
    if (!(await upi.confirm(tx.title))) return;
    setBusy(true);
    setErrors({});
    try {
      const data = toFormData({ ...v, ...tx.base, i18n: tx.i18n, topicIds, bookIds, ...upi.values }, { image, ...upi.files });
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
      title={course ? `Edit: ${course.title}` : 'Add Course'}
      onClose={onClose}
      size="xl"
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-admin" disabled={busy} onClick={save}>{busy ? <span className="spinner-border spinner-border-sm"></span> : 'Save'}</button>
        </>
      }
    >
      <FormErrors errors={errors} shown={['title', 'slug', 'type', 'bookIds', 'topicIds', 'price', 'discountPercent', 'level', 'popularRank', 'image', 'sortOrder', 'upiId', 'qrImage']} labels={{ description: 'Description' }} />
      <LangTabs texts={tx} />
      <div className="row g-3">
        <div className="col-md-8">
          <label className="form-label fw-semibold">Title * <LangMark /></label>
          <input className="form-control" {...tx.input('title')} />
          {err('title')}
        </div>
        <div className="col-md-4">
          <label className="form-label fw-semibold">URL slug</label>
          <input className="form-control" value={v.slug} onChange={set('slug')} placeholder="auto from title" />
          {err('slug')}
        </div>
        <div className="col-12">
          <label className="form-label fw-semibold">Description <LangMark /></label>
          <textarea className="form-control" rows={8} {...tx.input('description')} />
        </div>
        <div className="col-md-3">
          <label className="form-label fw-semibold">Price (₹) *</label>
          <input className="form-control" inputMode="decimal" value={v.price} onChange={set('price')} />
          {err('price')}
        </div>
        <div className="col-md-3">
          <label className="form-label fw-semibold">Discount shown (%)</label>
          <input className="form-control" inputMode="numeric" value={v.discountPercent} onChange={set('discountPercent')} />
          <div className="form-text">The struck-through price is calculated from it.</div>
          {err('discountPercent')}
        </div>
        <div className="col-md-3">
          <label className="form-label fw-semibold">Level <LangMark /></label>
          <input className="form-control" {...tx.input('level')} />
          {err('level')}
        </div>
        <div className="col-md-3">
          <label className="form-label fw-semibold">Home "Most Popular" position</label>
          <input className="form-control" inputMode="numeric" value={v.popularRank} onChange={set('popularRank')} placeholder="empty = not listed" />
          {err('popularRank')}
        </div>
        <div className="col-md-6">
          <ImageInput label="Course image" required={!course} current={course?.image} file={image} onFile={setImage} />
          {err('image')}
        </div>
        <div className="col-md-2">
          <label className="form-label fw-semibold">Sort order</label>
          <input className="form-control" inputMode="numeric" value={v.sortOrder} onChange={set('sortOrder')} />
          {err('sortOrder')}
        </div>
        <div className="col-md-4 d-flex flex-column justify-content-end gap-2">
          <div className="form-check">
            <input className="form-check-input" type="checkbox" id="cpub" checked={v.isPublished} onChange={set('isPublished')} />
            <label className="form-check-label" htmlFor="cpub">Published</label>
          </div>
          <div className="form-check">
            <input className="form-check-input" type="checkbox" id="cert" checked={v.hasCertificate} onChange={set('hasCertificate')} />
            <label className="form-check-label" htmlFor="cert">Shows "Certificate"</label>
          </div>
        </div>
        <div className="col-12">
          <label className="form-label fw-semibold" htmlFor="ctype">Type of course</label>
          <select className="form-select" id="ctype" value={v.type} onChange={set('type')}>
            {COURSE_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
          </select>
          <div className="form-text">Visitors can filter the Courses page by type. Every type can have video, text and PDF lessons.</div>
          {err('type')}
        </div>
        <div className="col-md-6">
          <span className="form-label fw-semibold d-block">Based on these books</span>
          <BookPicker value={bookIds} onChange={setBookIds} />
          <div className="form-text">The course page shows them with their awards.</div>
          {err('bookIds')}
        </div>
        <div className="col-12">
          <span className="form-label fw-semibold d-block">Shown on these Darshan and Health pages</span>
          <TopicPicker value={topicIds} onChange={setTopicIds} />
          {err('topicIds')}
        </div>
        <UpiFields upi={upi} error={err} />
      </div>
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

  return (
    <>
      <PageTitle title={course ? `Lessons: ${course.title}` : 'Lessons'} icon="fas fa-list-ol">
        <Link to="/admin/courses" className="btn btn-outline-secondary">
          <i className="fas fa-arrow-left"></i> Courses
        </Link>
        <button className="btn btn-admin" disabled={!course} onClick={() => setEditing('new')}>
          <i className="fas fa-plus"></i> Add Lesson
        </button>
      </PageTitle>
      <div className="admin-panel">
        {courseQuery.isError && <QueryError error={courseQuery.error} onRetry={() => void courseQuery.refetch()} />}
        {error && <QueryError error={error} onRetry={() => void refetch()} />}
        <p className="small text-muted">
          Paid lessons are only sent to students who bought the course. Mark a lesson <strong>Free</strong> to open it for every logged-in visitor.
        </p>
        {isLoading ? (
          <Loading />
        ) : (
          <div className="table-responsive">
            <table className="table table-hover admin-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Title</th>
                  <th>Content</th>
                  <th>Duration</th>
                  <th>Access</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {videos?.map((v, i) => (
                  <tr key={v.id}>
                    <td>{i + 1}</td>
                    <td>{v.title}</td>
                    <td>
                      <i className={`${LESSON_ICON[v.kind]} text-muted me-1`}></i>{' '}
                      {v.kind === 'video' ? <a href={`https://www.youtube.com/watch?v=${v.youtubeId}`} target="_blank" rel="noopener">{v.youtubeId}</a> : KIND_LABEL[v.kind]}
                    </td>
                    <td>{duration(v.durationSec)}</td>
                    <td>{v.isFree ? <span className="badge bg-success">Free</span> : <span className="badge bg-danger">Paid</span>}</td>
                    <td><StatusBadge status={v.isPublished ? 'published' : 'draft'} /></td>
                    <td className="text-end text-nowrap">
                      <button className="btn btn-sm btn-outline-secondary me-1" disabled={i === 0} onClick={() => move(i, -1)} title="Move up">
                        <i className="fas fa-arrow-up"></i>
                      </button>
                      <button className="btn btn-sm btn-outline-secondary me-1" disabled={i === videos.length - 1} onClick={() => move(i, 1)} title="Move down">
                        <i className="fas fa-arrow-down"></i>
                      </button>
                      <button className="btn btn-sm btn-admin me-1" onClick={() => setEditing(v)}>Edit</button>
                      <button className="btn btn-sm btn-outline-danger" onClick={() => remove(v)} title="Delete">
                        <i className="fas fa-trash"></i>
                      </button>
                    </td>
                  </tr>
                ))}
                {videos?.length === 0 && <EmptyRow cols={7} text="No lessons yet." />}
              </tbody>
            </table>
          </div>
        )}
      </div>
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
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setErrors({});
    // The API keeps only the content of the chosen kind. An empty duration clears it.
    const data = toFormData({ kind, ...tx.base, i18n: tx.i18n, youtube, isFree, isPublished, durationMinutes: kind === 'video' ? minutes.trim() : '' }, { pdf: kind === 'pdf' ? pdf : null });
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
  const err = (k: string) => errors[k] && <div className="invalid-feedback d-block">{errors[k]}</div>;

  return (
    <AdminModal
      title={lesson ? 'Edit Lesson' : 'Add Lesson'}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-admin" disabled={busy} onClick={save}>{busy ? <span className="spinner-border spinner-border-sm"></span> : 'Save'}</button>
        </>
      }
    >
      <FormErrors errors={errors} shown={['title', 'youtube', 'body', 'pdf', 'durationMinutes']} />
      <LangTabs texts={tx} />
      <div className="row g-3">
        <div className="col-md-8">
          <label className="form-label fw-semibold" htmlFor="ltitle">Title * <LangMark /></label>
          <input className="form-control" id="ltitle" {...tx.input('title')} />
          {err('title')}
        </div>
        <div className="col-md-4">
          <label className="form-label fw-semibold" htmlFor="lkind">Kind</label>
          <select className="form-select" id="lkind" value={kind} onChange={(e) => setKind(e.target.value as LessonKind)}>
            {LESSON_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </select>
        </div>
        {kind === 'video' && (
          <>
            <div className="col-md-8">
              <label className="form-label fw-semibold" htmlFor="lyoutube">YouTube link or video ID *</label>
              <input className="form-control" id="lyoutube" value={youtube} onChange={(e) => setYoutube(e.target.value)} placeholder="https://youtu.be/… or the 11-character ID" />
              {err('youtube')}
            </div>
            <div className="col-md-4">
              <label className="form-label fw-semibold" htmlFor="lminutes">Duration (minutes)</label>
              <input className="form-control" id="lminutes" inputMode="decimal" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
              {err('durationMinutes')}
            </div>
          </>
        )}
        {kind === 'text' && (
          <div className="col-12">
            <span className="form-label fw-semibold d-inline-block">Text * <LangMark /></span>
            <RichTextInput aria-label="Text of the lesson" {...tx.input('body')} />
            {err('body')}
          </div>
        )}
        {kind === 'pdf' && (
          <div className="col-12">
            <label className="form-label fw-semibold" htmlFor="lpdf">
              PDF * {lesson?.hasPdf && <span className="text-success small">(uploaded — choose a file to replace)</span>}
            </label>
            <input type="file" id="lpdf" className="form-control" accept="application/pdf" onChange={(e) => setPdf(e.target.files?.[0] ?? null)} />
            <div className="form-text">Private: only buyers can open it, unless the lesson is free. One file for both languages.</div>
            {err('pdf')}
          </div>
        )}
        <div className="col-12">
          <div className="form-check">
            <input className="form-check-input" type="checkbox" id="free" checked={isFree} onChange={(e) => setIsFree(e.target.checked)} />
            <label className="form-check-label" htmlFor="free">Free preview (open for any logged-in visitor)</label>
          </div>
          <div className="form-check">
            <input className="form-check-input" type="checkbox" id="vpub" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} />
            <label className="form-check-label" htmlFor="vpub">Published</label>
          </div>
        </div>
      </div>
    </AdminModal>
  );
}

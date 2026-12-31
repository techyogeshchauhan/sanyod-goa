import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ARTICLE_KINDS, TOPIC_ICONS, TOPIC_KINDS, TOPIC_SECTIONS } from '@shared/constants';
import type { AdminArticle, AdminLesson, AdminTopic } from '@shared/types/admin';
import type { ArticleKind, TopicKind, TopicSection } from '@shared/types/content';
import { ARTICLE_ICON, topicIcon, topicPath } from '@/utils/topics';
import { adminApi, toFormData } from '../api';
import { LangMark, LangTabs, useLangTexts } from '../LangTexts';
import { RichTextInput } from '../RichTextInput';
import { SECTION_LABEL, TopicPicker, topicTree, useTopics } from '../TopicPicker';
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
  SearchBox,
  StatusBadge,
  toast,
  useAdminList,
} from '../ui';

const TOPIC_KIND_LABEL: Record<TopicKind, string> = { topic: 'Topic', series: 'Series of teachings', teacher: 'Teacher (person)' };
const ARTICLE_KIND_LABEL: Record<ArticleKind, string> = { article: 'Article (text)', video: 'Video', audio: 'Audio recording' };

/** A labelled input with its error. `group`: the field has buttons, which must not be inside a label. */
function Field({ label, bilingual, error, hint, className, group, children }: { label: string; bilingual?: boolean; error?: string; hint?: string; className: string; group?: boolean; children: ReactNode }) {
  const Label = group ? 'div' : 'label';
  return (
    <div className={className}>
      <Label className="d-block">
        <span className="form-label fw-semibold d-inline-block">
          {label} {bilingual && <LangMark />}
        </span>
        {children}
      </Label>
      {hint && <div className="form-text">{hint}</div>}
      {error && <div className="invalid-feedback d-block">{error}</div>}
    </div>
  );
}

/** Saving a form: busy state, field errors, messages and refreshed lists. */
function useSave(path: string, id: string | undefined, what: string, onClose: () => void) {
  const qc = useQueryClient();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  async function save(data: FormData) {
    setBusy(true);
    setErrors({});
    try {
      if (id) await adminApi.form('patch', `${path}/${id}`, data);
      else await adminApi.form('post', path, data);
      toast(`${what} saved`);
      await qc.invalidateQueries({ queryKey: ['admin'] });
      onClose();
    } catch (e) {
      setErrors(fieldErrors(e));
      toast(errorMessage(e), 'error');
      setBusy(false);
    }
  }
  return { errors, busy, save };
}

function useRemove(path: string, what: string) {
  const qc = useQueryClient();
  return async (id: string, title: string) => {
    if (!(await confirmAction(`Delete this ${what.toLowerCase()}?`, `"${title}" will be removed permanently.`, 'Delete', true))) return;
    try {
      await adminApi.del(`${path}/${id}`);
      toast(`${what} deleted`);
      await qc.invalidateQueries({ queryKey: ['admin'] });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
}

function RowActions({ view, onEdit, onDelete }: { view: string | null; onEdit: () => void; onDelete: () => void }) {
  return (
    <td className="text-end text-nowrap">
      {view && (
        <a className="btn btn-sm btn-outline-secondary me-1" href={view} target="_blank" rel="noopener" title="View on the site">
          <i className="fas fa-external-link-alt"></i>
        </a>
      )}
      <button className="btn btn-sm btn-admin me-1" onClick={onEdit}>Edit</button>
      <button className="btn btn-sm btn-outline-danger" onClick={onDelete} title="Delete">
        <i className="fas fa-trash"></i>
      </button>
    </td>
  );
}

function SaveButtons({ busy, onSave, onClose }: { busy: boolean; onSave: () => void; onClose: () => void }) {
  return (
    <>
      <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
      <button className="btn btn-admin" disabled={busy} onClick={onSave}>{busy ? <span className="spinner-border spinner-border-sm"></span> : 'Save'}</button>
    </>
  );
}

// ---- Topics ------------------------------------------------------------------------

export function TopicsPage() {
  const topics = useTopics();
  const [section, setSection] = useState<TopicSection>('darshan');
  const [editing, setEditing] = useState<AdminTopic | 'new' | null>(null);
  const remove = useRemove('/topics', 'Topic');
  const tree = topicTree(topics.data ?? [], section);

  return (
    <>
      <PageTitle title="Darshan & Health topics" icon="fas fa-om">
        <button className="btn btn-admin" onClick={() => setEditing('new')}>
          <i className="fas fa-plus"></i> Add Topic
        </button>
      </PageTitle>
      <div className="admin-panel">
        <div className="btn-group mb-3" role="tablist" aria-label="Part of the site">
          {TOPIC_SECTIONS.map((s) => (
            <button key={s} type="button" role="tab" aria-selected={section === s} className={`btn btn-sm ${section === s ? 'btn-admin' : 'btn-outline-secondary'}`} onClick={() => setSection(s)}>
              {SECTION_LABEL[s]}
            </button>
          ))}
        </div>
        {topics.isError && <QueryError error={topics.error} onRetry={() => void topics.refetch()} />}
        {topics.isLoading ? (
          <Loading />
        ) : (
          <div className="table-responsive">
            <table className="table table-hover admin-table">
              <thead>
                <tr>
                  <th>Topic</th>
                  <th>Kind</th>
                  <th>Articles</th>
                  <th>Course lessons</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {tree.map((t) => (
                  <tr key={t.id}>
                    <td className={t.depth ? 'ps-5' : ''}>
                      <i className={`${topicIcon(t)} fa-fw text-muted me-2`}></i>
                      <strong>{t.title}</strong>
                      {t.i18n?.hi?.title && t.i18n.hi.title !== t.title && <span className="text-muted" lang="hi"> · {t.i18n.hi.title}</span>}
                      <div className="small text-muted">{topicPath(t.section, t.slug)}</div>
                    </td>
                    <td className="small">{TOPIC_KIND_LABEL[t.kind]}</td>
                    <td>{t.articles}</td>
                    <td>{t.lessonIds.length}</td>
                    <td><StatusBadge status={t.isPublished ? 'published' : 'draft'} /></td>
                    <RowActions view={t.isPublished ? topicPath(t.section, t.slug) : null} onEdit={() => setEditing(t)} onDelete={() => void remove(t.id, t.title)} />
                  </tr>
                ))}
                {tree.length === 0 && <EmptyRow cols={6} text="No topics yet." />}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {editing && <TopicForm topic={editing === 'new' ? null : editing} section={section} topics={topics.data ?? []} onClose={() => setEditing(null)} />}
    </>
  );
}

function TopicForm({ topic, section: openSection, topics, onClose }: { topic: AdminTopic | null; section: TopicSection; topics: AdminTopic[]; onClose: () => void }) {
  const [v, setV] = useState({
    section: topic?.section ?? openSection,
    kind: topic?.kind ?? ('topic' as TopicKind),
    parentId: topic?.parentId ?? '',
    slug: topic?.slug ?? '',
    icon: topic?.icon ?? '',
    isPublished: topic?.isPublished ?? false,
    sortOrder: String(topic?.sortOrder ?? 0),
  });
  const tx = useLangTexts({ title: topic?.title ?? '', summary: topic?.summary ?? '', body: topic?.body ?? '' }, topic?.i18n);
  const [lessonIds, setLessonIds] = useState(topic?.lessonIds ?? []);
  const [image, setImage] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const { errors, busy, save } = useSave('/topics', topic?.id, 'Topic', onClose);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const value = e.target instanceof HTMLInputElement && e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setV((s) => ({ ...s, [k]: value, ...(k === 'section' ? { parentId: '' } : {}) }));
  };
  const parents = topics.filter((t) => t.section === v.section && !t.parentId && t.id !== topic?.id);
  const hasChildren = topics.some((t) => t.parentId === topic?.id);

  return (
    <AdminModal
      title={topic ? `Edit: ${topic.title}` : 'Add Topic'}
      onClose={onClose}
      size="xl"
      footer={<SaveButtons busy={busy} onClose={onClose} onSave={() => void save(toFormData({ ...v, ...tx.base, i18n: tx.i18n, lessonIds, removeImage }, { image }))} />}
    >
      <FormErrors errors={errors} shown={['title', 'summary', 'body', 'section', 'parentId', 'slug', 'image', 'sortOrder']} />
      <LangTabs texts={tx} />
      <div className="row g-3">
        <Field className="col-md-8" label="Title *" bilingual error={errors.title}>
          <input className="form-control" {...tx.input('title')} />
        </Field>
        <Field className="col-md-4" label="URL slug" error={errors.slug}>
          <input className="form-control" value={v.slug} onChange={set('slug')} placeholder="auto from the English title" />
        </Field>
        <Field className="col-12" label="Short description" bilingual error={errors.summary} hint="One or two sentences for the card and for search engines.">
          <textarea className="form-control" rows={2} maxLength={500} {...tx.input('summary')} />
        </Field>
        <Field className="col-12" group label="Text" bilingual error={errors.body}>
          <RichTextInput aria-label="Text" {...tx.input('body')} />
        </Field>
        <Field className="col-md-3" label="Part of the site" error={errors.section}>
          <select className="form-select" value={v.section} onChange={set('section')} disabled={hasChildren}>
            {TOPIC_SECTIONS.map((s) => <option key={s} value={s}>{SECTION_LABEL[s]}</option>)}
          </select>
        </Field>
        <Field className="col-md-3" label="Kind">
          <select className="form-select" value={v.kind} onChange={set('kind')}>
            {TOPIC_KINDS.map((k) => <option key={k} value={k}>{TOPIC_KIND_LABEL[k]}</option>)}
          </select>
        </Field>
        <Field className="col-md-4" label="Belongs under" error={errors.parentId} hint={hasChildren ? 'This topic has sub-topics, so it stays at the top level.' : undefined}>
          <select className="form-select" value={v.parentId} onChange={set('parentId')} disabled={hasChildren}>
            <option value="">— top level —</option>
            {parents.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </Field>
        <Field className="col-md-2" label="Sort order" error={errors.sortOrder}>
          <input className="form-control" inputMode="numeric" value={v.sortOrder} onChange={set('sortOrder')} />
        </Field>
        <div className="col-md-6">
          <ImageInput label="Picture" current={removeImage ? null : topic?.image} file={image} onFile={setImage} />
          {topic?.image && (
            <label className="form-check">
              <input className="form-check-input" type="checkbox" checked={removeImage} onChange={(e) => setRemoveImage(e.target.checked)} /> Remove the current picture
            </label>
          )}
          {errors.image && <div className="invalid-feedback d-block">{errors.image}</div>}
        </div>
        <div className="col-md-6">
          <span className="form-label fw-semibold d-block">Icon (shown when there is no picture)</span>
          <div className="d-flex flex-wrap gap-1" role="radiogroup" aria-label="Icon">
            {TOPIC_ICONS.map((icon) => (
              <button
                key={icon}
                type="button"
                role="radio"
                aria-checked={v.icon === icon}
                aria-label={icon.replace('fas fa-', '')}
                className={`btn btn-sm ${v.icon === icon ? 'btn-admin' : 'btn-outline-secondary'}`}
                style={{ width: 36, padding: '0.35rem 0' }}
                onClick={() => setV((s) => ({ ...s, icon: s.icon === icon ? '' : icon }))}
              >
                <i className={icon}></i>
              </button>
            ))}
          </div>
        </div>
        <div className="col-12">
          <LessonPicker value={lessonIds} onChange={setLessonIds} />
        </div>
        <div className="col-12">
          <label className="form-check">
            <input className="form-check-input" type="checkbox" checked={v.isPublished} onChange={set('isPublished')} /> Published (visible on the site)
          </label>
        </div>
      </div>
    </AdminModal>
  );
}

/** Course lessons that explain the topic. The page shows their titles and links to the course. */
function LessonPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const { data } = useQuery({ queryKey: ['admin', 'lessons'], queryFn: () => adminApi.get<AdminLesson[]>('/lessons') });
  const byId = new Map(data?.map((l) => [l.id, l]));
  const courses = [...new Set(data?.map((l) => l.courseTitle))];
  return (
    <Field className="" group label="Lessons from courses" hint="The page shows the lesson's title and links to its course. Paid lessons stay locked.">
      {value.map((id) => (
        <span key={id} className="d-flex align-items-center gap-2 border rounded px-2 py-1 mb-1 bg-white">
          <span className="flex-grow-1 small">
            {byId.get(id)?.title ?? 'Removed lesson'} <span className="text-muted">· {byId.get(id)?.courseTitle}</span>
          </span>
          <button type="button" className="btn btn-sm btn-outline-danger" title="Remove the link" onClick={() => onChange(value.filter((x) => x !== id))}>
            <i className="fas fa-times"></i>
          </button>
        </span>
      ))}
      <select className="form-select" aria-label="Add a lesson" value="" onChange={(e) => e.target.value && onChange([...value, e.target.value])}>
        <option value="">Add a lesson…</option>
        {courses.map((c) => (
          <optgroup key={c} label={c}>
            {data?.filter((l) => l.courseTitle === c && !value.includes(l.id)).map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
          </optgroup>
        ))}
      </select>
    </Field>
  );
}

// ---- Articles ----------------------------------------------------------------------

export function ArticlesPage() {
  const [topicId, setTopicId] = useState('');
  const list = useAdminList<AdminArticle>('articles', '/articles', { topicId: topicId || undefined });
  const { data: topics = [] } = useTopics();
  const [editing, setEditing] = useState<AdminArticle | 'new' | null>(null);
  const remove = useRemove('/articles', 'Article');
  const topicById = new Map(topics.map((t) => [t.id, t]));
  const options = TOPIC_SECTIONS.flatMap((s) => topicTree(topics, s).map((t) => ({ value: t.id, label: `${t.depth ? '— ' : ''}${t.title}` })));
  /** Address under the first published topic; null while nobody can see it. */
  const viewPath = (a: AdminArticle) => {
    const topic = a.topicIds.map((id) => topicById.get(id)).find((t) => t?.isPublished);
    return a.isPublished && topic ? topicPath(topic.section, topic.slug, a.slug) : null;
  };

  return (
    <>
      <PageTitle title="Articles" icon="fas fa-file-alt">
        <button className="btn btn-admin" onClick={() => setEditing('new')}>
          <i className="fas fa-plus"></i> Add Article
        </button>
      </PageTitle>
      <div className="admin-panel">
        <p className="small text-muted">Teachings under the Darshan and Health topics: texts, free videos and audio recordings.</p>
        <div className="d-flex flex-wrap gap-2 mb-3">
          <SearchBox value={list.q} onChange={list.setQ} placeholder="Title…" />
          <FilterSelect
            value={topicId}
            onChange={(id) => {
              setTopicId(id);
              list.setPage(1);
            }}
            options={options}
            all="All topics"
          />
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
                  <th>Title</th>
                  <th>Kind</th>
                  <th>Topics</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {list.data?.data.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <strong>{a.title}</strong>
                      <div className="small text-muted">{a.slug}</div>
                    </td>
                    <td className="small text-nowrap"><i className={`${ARTICLE_ICON[a.kind]} text-muted me-1`}></i> {ARTICLE_KIND_LABEL[a.kind]}</td>
                    <td className="small">{a.topicIds.map((id) => topicById.get(id)?.title).filter(Boolean).join(', ')}</td>
                    <td><StatusBadge status={a.isPublished ? 'published' : 'draft'} /></td>
                    <RowActions view={viewPath(a)} onEdit={() => setEditing(a)} onDelete={() => void remove(a.id, a.title)} />
                  </tr>
                ))}
                {list.data?.data.length === 0 && <EmptyRow cols={5} text="No articles yet." />}
              </tbody>
            </table>
          </div>
        )}
        {list.data && <Pagination page={list.page} pageSize={list.pageSize} total={list.data.total} onPage={list.setPage} />}
      </div>
      {editing && <ArticleForm article={editing === 'new' ? null : editing} startTopic={topicId} onClose={() => setEditing(null)} />}
    </>
  );
}

function ArticleForm({ article, startTopic, onClose }: { article: AdminArticle | null; startTopic: string; onClose: () => void }) {
  const [v, setV] = useState({
    kind: article?.kind ?? ('article' as ArticleKind),
    slug: article?.slug ?? '',
    youtube: article?.youtubeId ?? '',
    isPublished: article?.isPublished ?? false,
    sortOrder: String(article?.sortOrder ?? 0),
  });
  const tx = useLangTexts({ title: article?.title ?? '', summary: article?.summary ?? '', body: article?.body ?? '' }, article?.i18n);
  const [topicIds, setTopicIds] = useState(article?.topicIds ?? (startTopic ? [startTopic] : []));
  const [image, setImage] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [audio, setAudio] = useState<File | null>(null);
  const { errors, busy, save } = useSave('/articles', article?.id, 'Article', onClose);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const value = e.target instanceof HTMLInputElement && e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setV((s) => ({ ...s, [k]: value }));
  };

  return (
    <AdminModal
      title={article ? `Edit: ${article.title}` : 'Add Article'}
      onClose={onClose}
      size="xl"
      footer={
        <SaveButtons
          busy={busy}
          onClose={onClose}
          onSave={() => void save(toFormData({ ...v, ...tx.base, i18n: tx.i18n, topicIds, removeImage }, { image, audio: v.kind === 'audio' ? audio : null }))}
        />
      }
    >
      <FormErrors errors={errors} shown={['title', 'summary', 'body', 'slug', 'topicIds', 'youtube', 'audio', 'image', 'sortOrder']} />
      <LangTabs texts={tx} />
      <div className="row g-3">
        <Field className="col-md-8" label="Title *" bilingual error={errors.title}>
          <input className="form-control" {...tx.input('title')} />
        </Field>
        <Field className="col-md-4" label="URL slug" error={errors.slug}>
          <input className="form-control" value={v.slug} onChange={set('slug')} placeholder="auto from the English title" />
        </Field>
        <Field className="col-md-4" label="Kind">
          <select className="form-select" value={v.kind} onChange={set('kind')}>
            {ARTICLE_KINDS.map((k) => <option key={k} value={k}>{ARTICLE_KIND_LABEL[k]}</option>)}
          </select>
        </Field>
        {v.kind === 'video' && (
          <Field className="col-md-8" label="YouTube link or video ID *" error={errors.youtube} hint="Everyone can watch this video. Paid videos belong in a course.">
            <input className="form-control" value={v.youtube} onChange={set('youtube')} placeholder="https://youtu.be/…" />
          </Field>
        )}
        {v.kind === 'audio' && (
          <Field className="col-md-8" label={article?.audio ? 'Replace the recording (MP3 or M4A)' : 'Recording (MP3 or M4A) *'} error={errors.audio}>
            {article?.audio && <audio className="w-100 mb-2" controls preload="none" src={article.audio}></audio>}
            <input type="file" className="form-control" accept=".mp3,.m4a,audio/mpeg,audio/mp4" onChange={(e) => setAudio(e.target.files?.[0] ?? null)} />
          </Field>
        )}
        <Field className="col-12" label="Short description" bilingual error={errors.summary} hint="One or two sentences for the card and for search engines.">
          <textarea className="form-control" rows={2} maxLength={500} {...tx.input('summary')} />
        </Field>
        <Field className="col-12" group label="Text" bilingual error={errors.body}>
          <RichTextInput aria-label="Text" {...tx.input('body')} />
        </Field>
        <div className="col-md-6">
          <span className="form-label fw-semibold d-block">Shown under these topics *</span>
          <TopicPicker value={topicIds} onChange={setTopicIds} />
          {errors.topicIds && <div className="invalid-feedback d-block">{errors.topicIds}</div>}
        </div>
        <div className="col-md-6">
          <ImageInput label="Picture" current={removeImage ? null : article?.image} file={image} onFile={setImage} />
          {article?.image && (
            <label className="form-check">
              <input className="form-check-input" type="checkbox" checked={removeImage} onChange={(e) => setRemoveImage(e.target.checked)} /> Remove the current picture
            </label>
          )}
          {errors.image && <div className="invalid-feedback d-block">{errors.image}</div>}
          <Field className="mt-3" label="Sort order" error={errors.sortOrder}>
            <input className="form-control" inputMode="numeric" value={v.sortOrder} onChange={set('sortOrder')} style={{ maxWidth: 120 }} />
          </Field>
        </div>
        <div className="col-12">
          <label className="form-check">
            <input className="form-check-input" type="checkbox" checked={v.isPublished} onChange={set('isPublished')} /> Published (visible on the site)
          </label>
        </div>
      </div>
    </AdminModal>
  );
}

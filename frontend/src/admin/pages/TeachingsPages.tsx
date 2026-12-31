import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ARTICLE_KINDS, TOPIC_ICONS, TOPIC_KINDS, TOPIC_SECTIONS } from '@shared/constants';
import type { AdminArticle, AdminLesson, AdminTopic } from '@shared/types/admin';
import type { ArticleKind, TopicKind, TopicSection } from '@shared/types/content';
import { ARTICLE_ICON, topicIcon, topicPath } from '@/utils/topics';
import { adminApi, toFormData } from '../api';
import { Check, Field, fieldErrors, FormActions, FormErrors, FormSection, ImageInput } from '../form';
import { LangTabs, useLangTexts } from '../LangTexts';
import { RichTextInput } from '../RichTextInput';
import { DataTable, FilterSelect, ListPanel, SearchBox, StatusFilter, useAdminList, useEditing, useLinked, type Column } from '../table';
import { SECTION_LABEL, TopicPicker, topicTree, useTopics } from '../TopicPicker';
import { AdminModal, confirmAction, DeleteButton, errorMessage, Loading, PageTitle, QueryError, StatusBadge, toast, ViewButton } from '../ui';

const TOPIC_KIND_LABEL: Record<TopicKind, string> = { topic: 'Topic', series: 'Series of teachings', teacher: 'Teacher (person)' };
const ARTICLE_KIND_LABEL: Record<ArticleKind, string> = { article: 'Article (text)', video: 'Video', audio: 'Audio recording' };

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

function RowActions({ title, view, onEdit, onDelete }: { title: string; view: string | null; onEdit: () => void; onDelete: () => void }) {
  return (
    <>
      <button className="btn btn-sm btn-row" onClick={onEdit}>
        Edit
      </button>
      {view && <ViewButton name={title} href={view} />}
      <DeleteButton name={title} onClick={onDelete} />
    </>
  );
}

/** The picture of a topic or article, with a way to take it away again. */
function PictureField({ saved, file, onFile, removed, onRemove, error }: { saved?: string | null; file: File | null; onFile: (f: File | null) => void; removed: boolean; onRemove: (v: boolean) => void; error?: string }) {
  return (
    <>
      <ImageInput label="Picture" current={removed ? null : saved} file={file} onFile={onFile} error={error} />
      {saved && <Check className="mt-2" label="Remove the current picture" checked={removed} onChange={(e) => onRemove(e.target.checked)} />}
    </>
  );
}

// ---- Topics ------------------------------------------------------------------------

export function TopicsPage() {
  const topics = useTopics();
  const [section, setSection] = useState<TopicSection>(useLinked().tab === 'health' ? 'health' : 'darshan');
  const [editing, setEditing] = useEditing<AdminTopic>();
  const remove = useRemove('/topics', 'Topic');
  const tree = topicTree(topics.data ?? [], section);

  const columns: Column<AdminTopic & { depth: 0 | 1 }>[] = [
    {
      head: 'Topic',
      kind: 'lead',
      cell: (t) => (
        <div className={`topic-cell${t.depth ? ' is-sub' : ''}`}>
          <i className={`${topicIcon(t)} fa-fw`} aria-hidden="true"></i>
          <div>
            <strong>{t.title}</strong>
            {t.i18n?.hi?.title && t.i18n.hi.title !== t.title && <small lang="hi">{t.i18n.hi.title}</small>}
            <small>{topicPath(t.section, t.slug)}</small>
          </div>
        </div>
      ),
    },
    { head: 'Kind', cell: (t) => TOPIC_KIND_LABEL[t.kind] },
    { head: 'Articles', kind: 'num', cell: (t) => t.articles },
    { head: 'Course lessons', kind: 'num', cell: (t) => t.lessonIds.length },
    { head: 'Status', cell: (t) => <StatusBadge status={t.isPublished ? 'published' : 'draft'} /> },
    {
      head: 'Actions',
      kind: 'actions',
      cell: (t) => (
        <RowActions title={t.title} view={t.isPublished ? topicPath(t.section, t.slug) : null} onEdit={() => setEditing(t)} onDelete={() => void remove(t.id, t.title)} />
      ),
    },
  ];

  return (
    <>
      <PageTitle title="Darshan & Health topics">
        <button className="btn btn-admin" onClick={() => setEditing('new')}>
          Add topic
        </button>
      </PageTitle>
      <section className="admin-panel is-list">
        <div className="admin-toolbar">
          <div className="tab-pair" role="tablist" aria-label="Part of the site">
            {TOPIC_SECTIONS.map((s) => (
              <button key={s} type="button" role="tab" aria-selected={section === s} onClick={() => setSection(s)}>
                {SECTION_LABEL[s]}
              </button>
            ))}
          </div>
        </div>
        {topics.isError && <QueryError error={topics.error} onRetry={() => void topics.refetch()} />}
        {topics.isLoading ? <Loading /> : <DataTable rows={tree} columns={columns} empty={`No ${SECTION_LABEL[section]} topics yet.`} />}
      </section>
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
      title={topic ? `Edit: ${topic.title}` : 'Add topic'}
      onClose={onClose}
      size="xl"
      footer={
        <FormActions
          save="Save topic"
          busy={busy}
          onCancel={onClose}
          onSave={() => void save(toFormData({ ...v, ...tx.base, i18n: tx.i18n, lessonIds, removeImage }, { image }))}
        />
      }
    >
      <LangTabs texts={tx} />
      <FormErrors errors={errors} shown={['title', 'summary', 'body', 'section', 'parentId', 'slug', 'image', 'sortOrder']} />
      <FormSection title="The topic">
        <Field className="col-12" label="Title" required bilingual error={errors.title}>
          <input className="form-control" {...tx.input('title')} />
        </Field>
        <Field className="col-12" label="Short description" bilingual error={errors.summary} hint="One or two sentences for the card and for search engines.">
          <textarea className="form-control" rows={2} maxLength={500} {...tx.input('summary')} />
        </Field>
        <Field className="col-12" group label="Text" bilingual error={errors.body}>
          <RichTextInput aria-label="Text" {...tx.input('body')} />
        </Field>
      </FormSection>
      <FormSection title="Place on the site">
        <Field className="col-sm-6" label="Part of the site" error={errors.section}>
          <select className="form-select" value={v.section} onChange={set('section')} disabled={hasChildren}>
            {TOPIC_SECTIONS.map((s) => (
              <option key={s} value={s}>
                {SECTION_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field className="col-sm-6" label="Kind">
          <select className="form-select" value={v.kind} onChange={set('kind')}>
            {TOPIC_KINDS.map((k) => (
              <option key={k} value={k}>
                {TOPIC_KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </Field>
        <Field
          className="col-sm-6"
          label="Belongs under"
          error={errors.parentId}
          hint={hasChildren ? 'This topic has sub-topics, so it stays at the top level.' : undefined}
        >
          <select className="form-select" value={v.parentId} onChange={set('parentId')} disabled={hasChildren}>
            <option value="">Top level</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </Field>
        <Field className="col-sm-6" label="Sort order" error={errors.sortOrder}>
          <input className="form-control" inputMode="numeric" value={v.sortOrder} onChange={set('sortOrder')} />
        </Field>
        <Field className="col-12" label="URL slug" error={errors.slug}>
          <input className="form-control" value={v.slug} onChange={set('slug')} placeholder="auto from the English title" />
        </Field>
      </FormSection>
      <FormSection title="Picture or icon" hint="The icon is shown when there is no picture.">
        <div className="col-md-6">
          <PictureField saved={topic?.image} file={image} onFile={setImage} removed={removeImage} onRemove={setRemoveImage} error={errors.image} />
        </div>
        <div className="col-md-6">
          <span className="form-label">Icon</span>
          <div className="icon-picker" role="radiogroup" aria-label="Icon">
            {TOPIC_ICONS.map((icon) => (
              <button
                key={icon}
                type="button"
                role="radio"
                aria-checked={v.icon === icon}
                aria-label={icon.replace('fas fa-', '')}
                onClick={() => setV((s) => ({ ...s, icon: s.icon === icon ? '' : icon }))}
              >
                <i className={icon} aria-hidden="true"></i>
              </button>
            ))}
          </div>
        </div>
      </FormSection>
      <FormSection title="On the website">
        <LessonPicker value={lessonIds} onChange={setLessonIds} />
        <Check className="col-12" label="Published (visible on the site)" checked={v.isPublished} onChange={set('isPublished')} />
      </FormSection>
    </AdminModal>
  );
}

/** Course lessons that explain the topic. The page shows their titles and links to the course. */
function LessonPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const { data } = useQuery({ queryKey: ['admin', 'lessons'], queryFn: () => adminApi.get<AdminLesson[]>('/lessons') });
  const byId = new Map(data?.map((l) => [l.id, l]));
  const courses = [...new Set(data?.map((l) => l.courseTitle))];
  return (
    <Field className="col-12" group label="Lessons from courses" hint="The page shows the lesson's title and links to its course. Paid lessons stay locked.">
      {value.map((id) => {
        const lesson = byId.get(id);
        return (
          <span key={id} className="picked">
            <span>
              {lesson?.title ?? 'Removed lesson'}
              {lesson && <small>{lesson.courseTitle}</small>}
            </span>
            <button
              type="button"
              className="btn btn-sm btn-icon is-danger"
              title="Remove the link"
              aria-label={`Remove ${lesson?.title ?? 'the lesson'}`}
              onClick={() => onChange(value.filter((x) => x !== id))}
            >
              <i className="fas fa-times" aria-hidden="true"></i>
            </button>
          </span>
        );
      })}
      <select className="form-select" aria-label="Add a lesson" value="" onChange={(e) => e.target.value && onChange([...value, e.target.value])}>
        <option value="">Add a lesson…</option>
        {courses.map((c) => (
          <optgroup key={c} label={c}>
            {data
              ?.filter((l) => l.courseTitle === c && !value.includes(l.id))
              .map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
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
  const [editing, setEditing] = useEditing<AdminArticle>();
  const remove = useRemove('/articles', 'Article');
  const topicById = new Map(topics.map((t) => [t.id, t]));
  const options = TOPIC_SECTIONS.flatMap((s) => topicTree(topics, s).map((t) => ({ value: t.id, label: `${t.depth ? '— ' : ''}${t.title}` })));
  /** Address under the first published topic; null while nobody can see it. */
  const viewPath = (a: AdminArticle) => {
    const topic = a.topicIds.map((id) => topicById.get(id)).find((t) => t?.isPublished);
    return a.isPublished && topic ? topicPath(topic.section, topic.slug, a.slug) : null;
  };

  const columns: Column<AdminArticle>[] = [
    {
      head: 'Title',
      kind: 'lead',
      cell: (a) => (
        <>
          <strong>{a.title}</strong>
          <small>{a.slug}</small>
        </>
      ),
    },
    {
      head: 'Kind',
      cell: (a) => (
        <>
          <i className={`${ARTICLE_ICON[a.kind]} cell-icon`} aria-hidden="true"></i>
          {ARTICLE_KIND_LABEL[a.kind]}
        </>
      ),
    },
    {
      head: 'Topics',
      cell: (a) =>
        a.topicIds
          .map((id) => topicById.get(id)?.title)
          .filter(Boolean)
          .join(', '),
    },
    { head: 'Status', cell: (a) => <StatusBadge status={a.isPublished ? 'published' : 'draft'} /> },
    {
      head: 'Actions',
      kind: 'actions',
      cell: (a) => <RowActions title={a.title} view={viewPath(a)} onEdit={() => setEditing(a)} onDelete={() => void remove(a.id, a.title)} />,
    },
  ];

  return (
    <>
      <PageTitle title="Articles">
        <button className="btn btn-admin" onClick={() => setEditing('new')}>
          Add article
        </button>
      </PageTitle>
      <p className="admin-lead">Teachings under the Darshan and Health topics: texts, free videos and audio recordings.</p>
      <ListPanel list={list} columns={columns} empty="No articles found.">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Title" />
        <StatusFilter value={list.status} onChange={list.setStatus} options={['published', 'draft']} />
        <FilterSelect
          value={topicId}
          onChange={(id) => {
            setTopicId(id);
            list.setPage(1);
          }}
          options={options}
          all="All topics"
        />
      </ListPanel>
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
      title={article ? `Edit: ${article.title}` : 'Add article'}
      onClose={onClose}
      size="xl"
      footer={
        <FormActions
          save="Save article"
          busy={busy}
          onCancel={onClose}
          onSave={() => void save(toFormData({ ...v, ...tx.base, i18n: tx.i18n, topicIds, removeImage }, { image, audio: v.kind === 'audio' ? audio : null }))}
        />
      }
    >
      <LangTabs texts={tx} />
      <FormErrors errors={errors} shown={['title', 'summary', 'body', 'slug', 'topicIds', 'youtube', 'audio', 'image', 'sortOrder']} />
      <FormSection title="The article">
        <Field className="col-md-8" label="Title" required bilingual error={errors.title}>
          <input className="form-control" {...tx.input('title')} />
        </Field>
        <Field className="col-md-4" label="Kind">
          <select className="form-select" value={v.kind} onChange={set('kind')}>
            {ARTICLE_KINDS.map((k) => (
              <option key={k} value={k}>
                {ARTICLE_KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </Field>
        {v.kind === 'video' && (
          <Field className="col-12" label="YouTube link or video ID" required error={errors.youtube} hint="Everyone can watch this video. Paid videos belong in a course.">
            <input className="form-control" value={v.youtube} onChange={set('youtube')} placeholder="https://youtu.be/…" />
          </Field>
        )}
        {v.kind === 'audio' && (
          <Field className="col-12" label={article?.audio ? 'Replace the recording (MP3 or M4A)' : 'Recording (MP3 or M4A)'} required={!article?.audio} error={errors.audio}>
            {(id) => (
              <>
                {article?.audio && <audio className="w-100 mb-2" controls preload="none" src={article.audio}></audio>}
                <input id={id} type="file" className="form-control" accept=".mp3,.m4a,audio/mpeg,audio/mp4" onChange={(e) => setAudio(e.target.files?.[0] ?? null)} />
              </>
            )}
          </Field>
        )}
        <Field className="col-12" label="Short description" bilingual error={errors.summary} hint="One or two sentences for the card and for search engines.">
          <textarea className="form-control" rows={2} maxLength={500} {...tx.input('summary')} />
        </Field>
        <Field className="col-12" group label="Text" bilingual error={errors.body}>
          <RichTextInput aria-label="Text" {...tx.input('body')} />
        </Field>
        <div className="col-12">
          <PictureField saved={article?.image} file={image} onFile={setImage} removed={removeImage} onRemove={setRemoveImage} error={errors.image} />
        </div>
      </FormSection>
      <FormSection title="On the website">
        <Field className="col-12" group label="Shown under these topics" required error={errors.topicIds}>
          <TopicPicker value={topicIds} onChange={setTopicIds} />
        </Field>
        <Field className="col-md-8" label="URL slug" error={errors.slug}>
          <input className="form-control" value={v.slug} onChange={set('slug')} placeholder="auto from the English title" />
        </Field>
        <Field className="col-md-4" label="Sort order" error={errors.sortOrder}>
          <input className="form-control" inputMode="numeric" value={v.sortOrder} onChange={set('sortOrder')} />
        </Field>
        <Check className="col-12" label="Published (visible on the site)" checked={v.isPublished} onChange={set('isPublished')} />
      </FormSection>
    </AdminModal>
  );
}

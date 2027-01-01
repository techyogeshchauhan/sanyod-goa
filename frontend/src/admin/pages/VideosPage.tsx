import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { CHANNEL_DATA_DAYS, CHANNEL_VIDEO_KINDS, CHANNEL_WARN_DAYS, RING_SIZE, VIDEO_SUBJECTS } from '@shared/constants';
import type { AdminChannelVideo, ChannelState, ChannelSyncResult, ChannelVideoKind, VideoSubject } from '@shared/types/video';
import { clock, shortDate } from '@/utils/format';
import { adminApi } from '../api';
import { Field, fieldErrors, FormActions, FormErrors, FormSection } from '../form';
import { age, isLate, KeyFigures } from '../KeyFigures';
import { LangTabs, useLangTexts } from '../LangTexts';
import { FilterSelect, ListPanel, SearchBox, StatusFilter, useAdminList, useEditing, useLinkedStatus, type Column } from '../table';
import { AdminModal, errorMessage, PageTitle, StatusBadge, toast, ViewButton } from '../ui';

const STATUSES = [
  { value: 'new', label: 'Waiting' },
  { value: 'published', label: 'Published' },
  { value: 'hidden', label: 'Hidden' },
  { value: 'unavailable', label: 'Not on YouTube' },
];
const KIND: Record<ChannelVideoKind, string> = { video: 'Video', short: 'Short' };
const SUBJECT: Record<VideoSubject, string> = {
  sankhya: 'Sankhya philosophy',
  meditation: 'Meditation and practice',
  life: 'Life and spirituality',
  yogis: 'Stories of the yogis',
  india: 'Know India',
  gurukul: 'Gurukul and gatherings',
  gita: 'Gita, verse by verse',
};
const options = <T extends string>(values: readonly T[], names: Record<T, string>) => values.map((value) => ({ value, label: names[value] }));
const places = Array.from({ length: RING_SIZE }, (_, i) => i + 1);

function Status({ video: v }: { video: AdminChannelVideo }) {
  if (!v.isAvailable) return <StatusBadge status="not on YouTube" tone="stop" />;
  return <StatusBadge status={v.status === 'new' ? 'waiting' : v.status} tone={v.status === 'new' ? 'wait' : undefined} />;
}

/** Videos of Maharaj Ji's YouTube channel: what visitors see of it, under which title and subject. */
export default function VideosPage() {
  const qc = useQueryClient();
  const [kind, setKind] = useState('');
  const [subject, setSubject] = useState('');
  const list = useAdminList<AdminChannelVideo>(
    'channel-videos',
    '/channel-videos',
    { kind: kind || undefined, subject: subject || undefined },
    25,
    useLinkedStatus(STATUSES.map((s) => s.value)),
  );
  const [editing, setEditing] = useEditing<AdminChannelVideo>();
  const [checking, setChecking] = useState(false);

  async function checkNow() {
    setChecking(true);
    try {
      const { added, lost } = await adminApi.post<ChannelSyncResult>('/channel-videos/sync');
      toast(added ? `New videos: ${added}` : lost ? `No new videos. No longer on YouTube: ${lost}` : 'No new videos');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setChecking(false);
    await qc.invalidateQueries({ queryKey: ['admin'] });
  }

  async function setStatus(v: AdminChannelVideo, status: 'published' | 'hidden') {
    try {
      await adminApi.patch(`/channel-videos/${v.id}`, { status });
      toast(status === 'published' ? 'Video published' : 'Video hidden');
      await qc.invalidateQueries({ queryKey: ['admin'] });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  const columns: Column<AdminChannelVideo>[] = [
    {
      head: 'Picture',
      kind: 'thumb',
      cell: (v) => <img src={`https://i.ytimg.com/vi_webp/${v.youtubeId}/mqdefault.webp`} alt="" className="admin-thumb admin-thumb-lg" loading="lazy" />,
    },
    {
      head: 'Title',
      kind: 'lead',
      cell: (v) => {
        const hindi = v.i18n?.hi?.title;
        return (
          <>
            <strong lang={hindi === v.title ? 'hi' : 'en'}>{v.title}</strong>
            {hindi && hindi !== v.title && <small lang="hi">{hindi}</small>}
          </>
        );
      },
    },
    {
      head: 'Subject',
      cell: (v) => (
        <>
          {v.subject ? SUBJECT[v.subject] : 'None yet'}
          <small>{[KIND[v.kind], clock(v.durationSec), shortDate(v.publishedAt)].filter(Boolean).join(', ')}</small>
        </>
      ),
    },
    { head: 'Ring', kind: 'num', cell: (v) => v.ringPosition ?? '' },
    { head: 'Status', cell: (v) => <Status video={v} /> },
    {
      head: 'Actions',
      kind: 'actions',
      cell: (v) => (
        <>
          {v.status !== 'published' && v.isAvailable && (
            <button type="button" className="btn btn-sm btn-row" aria-label={`Publish ${v.title}`} onClick={() => void setStatus(v, 'published')}>
              Publish
            </button>
          )}
          {v.status !== 'hidden' && v.isAvailable && (
            <button type="button" className="btn btn-sm btn-row" aria-label={`Hide ${v.title}`} onClick={() => void setStatus(v, 'hidden')}>
              Hide
            </button>
          )}
          <button type="button" className="btn btn-sm btn-row" aria-label={`Edit ${v.title}`} onClick={() => setEditing(v)}>
            Edit
          </button>
          {v.status === 'published' && v.isAvailable && <ViewButton name={v.title} href={`/videos/${v.youtubeId}`} />}
        </>
      ),
    },
  ];

  return (
    <>
      <PageTitle title="Maharaj Ji's videos">
        <button type="button" className="btn btn-admin" disabled={checking} onClick={() => void checkNow()}>
          {checking && <span className="spinner-border spinner-border-sm" aria-hidden="true"></span>}
          Check channel now
        </button>
      </PageTitle>
      <p className="admin-lead">Videos and Shorts of the YouTube channel भारत TALKS. A new one waits here until you publish it.</p>
      <ChannelNotice />
      <KeyFigures
        of={({ videos: v }) => [
          { label: 'on the site', value: v.published, status: 'published' },
          { label: 'waiting', value: v.waiting, wait: v.waiting > 0, status: 'new' },
          { label: 'hidden', value: v.hidden, status: 'hidden' },
        ]}
        list={list}
      />
      <ListPanel list={list} columns={columns} empty="No videos found.">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Title" />
        <StatusFilter value={list.status} onChange={list.setStatus} options={STATUSES} />
        <FilterSelect
          value={kind}
          onChange={(v) => {
            setKind(v);
            list.setPage(1);
          }}
          options={options(CHANNEL_VIDEO_KINDS, KIND)}
          all="Videos and Shorts"
        />
        <FilterSelect
          value={subject}
          onChange={(v) => {
            setSubject(v);
            list.setPage(1);
          }}
          options={options(VIDEO_SUBJECTS, SUBJECT)}
          all="All subjects"
        />
      </ListPanel>
      {editing && editing !== 'new' && <VideoForm video={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/** When the channel was last read, and what to do if that stopped working. */
function ChannelNotice() {
  const { data: state } = useQuery({ queryKey: ['admin', 'channel-state'], queryFn: () => adminApi.get<ChannelState>('/channel-videos/state') });
  if (!state) return null;
  const { lastCheckAt: last, lastError, hasKey } = state;
  const late = !last || isLate(last, CHANNEL_WARN_DAYS);
  if (hasKey && !late && !lastError) return <p className="text-muted small">Last checked {age(last)} ago. The website checks every 6 hours.</p>;
  return (
    <div className="alert alert-warning">
      {!hasKey && <p className="mb-1">The website has no key for the YouTube Data API, so it cannot find new videos. The key belongs into YOUTUBE_API_KEY on the server.</p>}
      {lastError && <p className="mb-1">The last check failed: {lastError}</p>}
      <p className="mb-0">
        {last ? `YouTube last answered ${age(last)} ago.` : 'The channel has never been read.'} The videos leave the website when YouTube has not answered for {CHANNEL_DATA_DAYS} days.
      </p>
    </div>
  );
}

function VideoForm({ video, onClose }: { video: AdminChannelVideo; onClose: () => void }) {
  const qc = useQueryClient();
  const tx = useLangTexts({ title: video.title }, video.i18n);
  const [v, setV] = useState({
    kind: video.kind,
    subject: video.subject,
    part: String(video.part ?? ''),
    ringPosition: String(video.ringPosition ?? ''),
    status: video.status === 'new' ? '' : video.status,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((s) => ({ ...s, [k]: e.target.value }));

  async function save() {
    setBusy(true);
    setErrors({});
    try {
      await adminApi.patch(`/channel-videos/${video.id}`, {
        ...tx.base,
        i18n: tx.i18n,
        kind: v.kind,
        subject: v.subject,
        part: v.part.trim() ? Number(v.part) : null,
        ringPosition: v.kind === 'video' && v.ringPosition ? Number(v.ringPosition) : null,
        status: v.status || undefined,
      });
      toast('Video saved');
      await qc.invalidateQueries({ queryKey: ['admin'] });
      onClose();
    } catch (e) {
      setErrors(fieldErrors(e));
      toast(errorMessage(e), 'error');
      setBusy(false);
    }
  }

  return (
    <AdminModal title={`Edit: ${video.title}`} onClose={onClose} footer={<FormActions save="Save video" busy={busy} onCancel={onClose} onSave={() => void save()} />}>
      <LangTabs texts={tx} />
      <FormErrors errors={errors} shown={['title', 'subject', 'part', 'ringPosition', 'status', 'kind']} />
      <FormSection title="Title" hint="Only on this website. The title on YouTube stays as it is.">
        <Field className="col-12" label="Title" required bilingual error={errors.title} hint={video.sourceTitle && `On YouTube: ${video.sourceTitle}`}>
          <input className="form-control" maxLength={200} {...tx.input('title')} />
        </Field>
      </FormSection>
      <FormSection title="Place on the website">
        <Field className="col-sm-6" label="Subject" error={errors.subject}>
          <select className="form-select" value={v.subject} onChange={set('subject')}>
            <option value="">None yet</option>
            {options(VIDEO_SUBJECTS, SUBJECT).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
        <Field className="col-sm-6" label="Number in its series" hint="Class, chapter or Gita verse. Empty if it is not part of a series." error={errors.part}>
          <input className="form-control" inputMode="numeric" value={v.part} onChange={set('part')} />
        </Field>
        <Field className="col-sm-6" label="Format" hint="Shorts are upright and have a row of their own." error={errors.kind}>
          <select className="form-select" value={v.kind} onChange={set('kind')}>
            {options(CHANNEL_VIDEO_KINDS, KIND).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
        {v.kind === 'video' && (
          <Field
            className="col-sm-6"
            label="Place in the ring of the home page"
            hint={video.hd ? 'The video that has this place now leaves the ring.' : 'YouTube has only a small picture of this video. It looks blurred at the front of the ring.'}
            error={errors.ringPosition}
          >
            <select className="form-select" value={v.ringPosition} onChange={set('ringPosition')}>
              <option value="">Not in the ring</option>
              {places.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field className="col-sm-6" label="Status" error={errors.status}>
          <select className="form-select" value={v.status} onChange={set('status')}>
            {video.status === 'new' && <option value="">Waiting</option>}
            <option value="published">Published</option>
            <option value="hidden">Hidden</option>
          </select>
        </Field>
      </FormSection>
    </AdminModal>
  );
}

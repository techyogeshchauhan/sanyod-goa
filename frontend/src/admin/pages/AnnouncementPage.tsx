import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import type { AdminAnnouncement, AdminCourse, AdminEvent, AnnouncementState } from '@shared/types/admin';
import { languageOf } from '@shared/utils/i18n';
import { Notice } from '@/components/layout/AnnouncementBar';
import { MENU, type MenuLink } from '@/components/layout/menu';
import { useLinkText } from '@/components/layout/useMenu';
import { adminApi } from '../api';
import { fullDay } from '../charts';
import { Check, Field, fieldErrors, FormSection } from '../form';
import { LangTabs, useLangTexts } from '../LangTexts';
import { errorMessage, Loading, PageTitle, QueryError, StatusBadge, toast, type Tone } from '../ui';

/** Message on top of every page of the website. */
export default function AnnouncementPage() {
  const { data, dataUpdatedAt, error, refetch } = useQuery({ queryKey: ['admin', 'announcement'], queryFn: () => adminApi.get<AdminAnnouncement>('/announcement'), refetchOnWindowFocus: false });
  return (
    <>
      <PageTitle title="Announcement" />
      <p className="admin-lead">One message on top of every page of the website: a new programme, a holiday, a change of the opening hours.</p>
      {data ? <AnnouncementForm key={dataUpdatedAt} saved={data} /> : error ? <QueryError error={error} onRetry={() => void refetch()} /> : <Loading />}
    </>
  );
}

const STATE: Record<AnnouncementState, { text: (a: AdminAnnouncement) => string; status: string; tone: Tone }> = {
  off: { status: 'not shown', tone: 'idle', text: () => 'Visitors see no message.' },
  scheduled: { status: 'starts later', tone: 'move', text: (a) => `Visitors see the message from ${fullDay(a.startDay)}.` },
  on: { status: 'shown now', tone: 'good', text: (a) => (a.endDay ? `Visitors see the message until the end of ${fullDay(a.endDay)}.` : 'Visitors see the message until you switch it off.') },
  ended: { status: 'over', tone: 'idle', text: (a) => `Its last day was ${fullDay(a.endDay)}.` },
};

/** Pages of the website to choose from. Any other address can be typed. */
function SitePages({ id }: { id: string }) {
  const linkText = useLinkText();
  const links: MenuLink[] = MENU.flatMap((m) => ('children' in m ? m.children : [m]));
  const { data: events } = useQuery({ queryKey: ['admin', 'events', 'all'], queryFn: () => adminApi.list<AdminEvent>('/events', { pageSize: 200 }) });
  const { data: courses } = useQuery({ queryKey: ['admin', 'courses', 'all'], queryFn: () => adminApi.list<AdminCourse>('/courses', { pageSize: 200 }) });
  return (
    <datalist id={id}>
      {links.map((l) => (
        <option key={l.to} value={l.to}>
          {linkText(l)}
        </option>
      ))}
      {events?.data.filter((e) => e.isPublished).map((e) => (
        <option key={e.id} value={`/programs/${e.slug}`}>
          {`Programme: ${e.title}`}
        </option>
      ))}
      {courses?.data.filter((c) => c.isPublished).map((c) => (
        <option key={c.id} value={`/courses/${c.slug}`}>
          {`Course: ${c.title}`}
        </option>
      ))}
    </datalist>
  );
}

function AnnouncementForm({ saved }: { saved: AdminAnnouncement }) {
  const qc = useQueryClient();
  const pagesId = useId();
  const [v, setV] = useState({ enabled: saved.enabled, linkUrl: saved.linkUrl, startDay: saved.startDay, endDay: saved.endDay });
  const tx = useLangTexts({ text: saved.text, linkText: saved.linkText }, saved.i18n);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: 'linkUrl' | 'startDay' | 'endDay') => (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  const state = STATE[saved.state];

  async function save() {
    setBusy(true);
    setErrors({});
    try {
      const next = await adminApi.put<AdminAnnouncement>('/announcement', { ...v, ...tx.base, i18n: tx.i18n });
      qc.setQueryData(['admin', 'announcement'], next);
      toast(next.state === 'on' ? 'Saved. Visitors see it within a minute.' : 'Announcement saved');
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(fields);
      toast(Object.keys(fields).length ? 'Please check the highlighted fields' : errorMessage(err), 'error');
      setBusy(false);
    }
  }

  const texts = (['hi', 'en'] as const).map((l) => ({
    lang: l,
    name: l === 'hi' ? 'Hindi site' : 'English site',
    text: tx.i18n[l]?.text || tx.base.text,
    link: v.linkUrl && (tx.i18n[l]?.linkText || tx.base.linkText),
  }));

  return (
    <section className="admin-panel settings announcement">
      <div className="announcement-state">
        <StatusBadge status={state.status} tone={state.tone} />
        <span>{state.text(saved)}</span>
      </div>
      <div className="announcement-previews" aria-label="Preview" role="group">
        {texts.map((t) => (
          <figure key={t.lang}>
            <figcaption>{t.name}</figcaption>
            <div lang={t.text ? languageOf(t.text) : undefined}>
              <Notice text={t.text || 'Your message'} link={t.link ? <span className="site-notice-link">{t.link}</span> : undefined} />
            </div>
          </figure>
        ))}
      </div>
      <LangTabs texts={tx} />
      <FormSection title="The message" hint="Short and clear: one sentence. The link is optional.">
        <Field className="col-12" label="Message" required bilingual error={errors.text}>
          <input className="form-control" maxLength={200} {...tx.input('text', 'e.g. Registration for the Goa yoga camp is open')} />
        </Field>
        <Field className="col-sm-5" label="Text of the link" bilingual error={errors.linkText}>
          <input className="form-control" maxLength={40} {...tx.input('linkText', 'e.g. Book your seat')} />
        </Field>
        <Field className="col-sm-7" label="Link opens" error={errors.linkUrl} hint="Choose a page of the website from the list, or paste a full web address.">
          <input className="form-control" list={pagesId} maxLength={500} value={v.linkUrl} onChange={set('linkUrl')} placeholder="/programs" />
        </Field>
        <SitePages id={pagesId} />
      </FormSection>
      <FormSection title="When it is shown" hint="Without days it is shown as long as it is switched on. The days follow the time in India.">
        <Check
          className="col-12"
          label="Show the message on the website"
          checked={v.enabled}
          onChange={(e) => {
            const { checked } = e.target;
            setV((s) => ({ ...s, enabled: checked }));
          }}
        />
        <Field className="col-sm-6" label="First day" error={errors.startDay}>
          <input type="date" className="form-control" value={v.startDay} onChange={set('startDay')} />
        </Field>
        <Field className="col-sm-6" label="Last day" error={errors.endDay}>
          <input type="date" className="form-control" value={v.endDay} min={v.startDay || undefined} onChange={set('endDay')} />
        </Field>
      </FormSection>
      <div className="save-bar">
        <button type="button" className="btn btn-admin" disabled={busy} onClick={() => void save()}>
          Save announcement
        </button>
      </div>
    </section>
  );
}

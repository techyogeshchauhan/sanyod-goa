import { useQuery } from '@tanstack/react-query';
import { TOPIC_SECTIONS } from '@shared/constants';
import type { AdminTopic } from '@shared/types/admin';
import type { TopicSection } from '@shared/types/content';
import { adminApi } from './api';

export const SECTION_LABEL: Record<TopicSection, string> = { darshan: 'Darshan', health: 'Health' };

export const useTopics = () => useQuery({ queryKey: ['admin', 'topics'], queryFn: () => adminApi.get<AdminTopic[]>('/topics') });

/** The topics of a section as a tree: each parent followed by its sub-topics. */
export function topicTree(topics: AdminTopic[], section: TopicSection): (AdminTopic & { depth: 0 | 1 })[] {
  const own = topics.filter((t) => t.section === section);
  return own.filter((t) => !t.parentId).flatMap((t) => [{ ...t, depth: 0 as const }, ...own.filter((c) => c.parentId === t.id).map((c) => ({ ...c, depth: 1 as const }))]);
}

/** Tick list of Darshan and Health topics. */
export function TopicPicker({ value, onChange, sections = TOPIC_SECTIONS }: { value: string[]; onChange: (ids: string[]) => void; sections?: readonly TopicSection[] }) {
  const { data } = useTopics();
  if (!data) return <div className="small text-muted">Loading topics…</div>;
  const shown = sections.map((s) => ({ section: s, tree: topicTree(data, s) })).filter((s) => s.tree.length);
  if (!shown.length) return <div className="small text-muted">There are no topics yet. Add them under "Darshan &amp; Health topics".</div>;
  return (
    <div className="border rounded p-2 bg-white" style={{ maxHeight: 220, overflowY: 'auto' }} role="group" aria-label="Topics">
      {shown.map(({ section, tree }) => (
        <div key={section} className="mb-2">
          {shown.length > 1 && <div className="small text-uppercase text-muted fw-semibold">{SECTION_LABEL[section]}</div>}
          {tree.map((t) => (
            <label key={t.id} className={`form-check mb-0${t.depth ? ' ms-4' : ''}`}>
              <input
                className="form-check-input"
                type="checkbox"
                checked={value.includes(t.id)}
                onChange={(e) => onChange(e.target.checked ? [...value, t.id] : value.filter((id) => id !== t.id))}
              />
              {t.title}
              {!t.isPublished && <span className="text-muted small"> (draft)</span>}
            </label>
          ))}
        </div>
      ))}
    </div>
  );
}

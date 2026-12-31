import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { SectionFigures } from '@shared/types/admin';
import { grouped } from '@/utils/format';
import { adminApi } from './api';
import type { LinkState } from './nav';

/** Live figures of every section: the dashboard's list and the line on top of the list pages share one request. */
export const useSections = () =>
  useQuery({ queryKey: ['admin', 'sections'], queryFn: () => adminApi.get<SectionFigures>('/sections'), staleTime: 15_000, refetchInterval: 60_000 });

const DAY_MS = 86_400_000;
/** "3 hours", "2 days" since a moment. */
export function age(since: string): string {
  const hours = Math.max(0, (Date.now() - Date.parse(since)) / 3_600_000);
  const [n, unit] = hours < 1 ? [Math.round(hours * 60), 'minute'] : hours < 48 ? [Math.floor(hours), 'hour'] : [Math.floor(hours / 24), 'day'];
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}
export const isLate = (since: string, days: number) => Date.now() - Date.parse(since) > days * DAY_MS;

interface Figure {
  label: string;
  value: number | string;
  /** Waits for a person (saffron), or something is wrong (red). */
  wait?: boolean;
  bad?: boolean;
  /** Clicking it sets the status filter of the list below. */
  status?: string;
  /** Clicking it opens another page. */
  to?: string;
  state?: LinkState;
}

/** The line of figures on top of a list page. It stays away when the figures can't be loaded: the list still works. */
export function KeyFigures({ of, list }: { of: (f: SectionFigures) => Figure[]; list?: { status: string; setStatus: (status: string) => void } }) {
  const { data, isError } = useSections();
  if (isError && !data) return null;
  return (
    <div className="key-figures" aria-busy={!data}>
      {data &&
        of(data).map((f) => {
          const text = (
            <>
              <strong className={f.bad ? 'is-bad' : f.wait ? 'is-wait' : undefined}>{typeof f.value === 'number' ? grouped(f.value) : f.value}</strong>
              <span>{f.label}</span>
            </>
          );
          if (f.to) {
            return (
              <Link key={f.label} to={f.to} state={f.state}>
                {text}
              </Link>
            );
          }
          if (list && f.status !== undefined) {
            const { status } = f;
            return (
              <button key={f.label} type="button" title="Show these in the list" aria-pressed={list.status === status} onClick={() => list.setStatus(status)}>
                {text}
              </button>
            );
          }
          return <div key={f.label}>{text}</div>;
        })}
    </div>
  );
}

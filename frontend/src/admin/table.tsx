import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import type { Paginated } from '@shared/types/api';
import { adminApi, type ListParams } from './api';
import type { LinkState } from './nav';
import { capitalize, Loading, QueryError } from './ui';

/** Paginated admin list with search/filter state. */
export function useAdminList<T>(key: string, path: string, extra: ListParams = {}, pageSize = 25, initialStatus = '') {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState(useLinked().q ?? '');
  const [status, setStatus] = useState(initialStatus);
  const params: ListParams = { page, pageSize, q: q || undefined, status: status || undefined, ...extra };
  const query = useQuery<Paginated<T>>({
    queryKey: ['admin', key, params],
    queryFn: () => adminApi.list<T>(path, params),
    placeholderData: keepPreviousData,
  });
  // After deleting the last row of the last page, step back to the new last page.
  const total = query.data?.total;
  useEffect(() => {
    if (total === undefined || query.isPlaceholderData) return;
    const last = Math.max(1, Math.ceil(total / pageSize));
    if (page > last) setPage(last);
  }, [total, page, pageSize, query.isPlaceholderData]);
  return {
    ...query,
    page,
    setPage,
    /** Back to page 1 with no search (e.g. when switching tabs). */
    reset: () => {
      setQ('');
      setPage(1);
    },
    q,
    setQ: (v: string) => {
      setQ(v);
      setPage(1);
    },
    status,
    setStatus: (v: string) => {
      setStatus(v);
      setPage(1);
    },
    pageSize,
  };
}

/** What the link that opened this page handed over (filter, search text, tab), read once when the page opens. */
export function useLinked(): LinkState {
  const { state } = useLocation();
  const [initial] = useState(() => (state as LinkState | null) ?? {});
  // Used up: a reload or the Back button must not open an "Add …" dialog again. Not a navigation, which would remount the page.
  useEffect(() => {
    if (initial.add) window.history.replaceState({ ...window.history.state, usr: null }, '');
  }, [initial]);
  return initial;
}

/** Starting filter, if it is one of the page's own. */
export function useLinkedStatus(allowed: readonly string[]): string {
  const { status = '' } = useLinked();
  return allowed.includes(status) ? status : '';
}

/** Record in the edit dialog; 'new' from the start when the page was opened by an "Add …" link. */
export function useEditing<T>() {
  const { add } = useLinked();
  return useState<T | 'new' | null>(add ? 'new' : null);
}

/** Search box that reports its value after the user stops typing. */
export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    const id = window.setTimeout(() => text !== value && onChange(text), 350);
    return () => window.clearTimeout(id);
  }, [text, value, onChange]);
  return (
    <div className="search-box">
      <i className="fas fa-search" aria-hidden="true"></i>
      <input
        type="search"
        className="form-control"
        aria-label={`Search: ${placeholder}`}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
    </div>
  );
}

type Option = string | { value: string; label: string };
const toOption = (o: Option) => (typeof o === 'string' ? { value: o, label: capitalize(o) } : o);

/** One-click filter for a short, fixed list (a status). */
export function StatusFilter({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: readonly Option[] }) {
  const name = useId();
  return (
    <div className="status-filter" role="radiogroup" aria-label="Status">
      {[{ value: '', label: 'All' }, ...options.map(toOption)].map((o) => (
        <label key={o.value}>
          <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />
          <span>{o.label}</span>
        </label>
      ))}
    </div>
  );
}

/** Filter for a longer list. `all` is the "no filter" choice, e.g. "All categories". */
export function FilterSelect({ value, onChange, options, all }: { value: string; onChange: (v: string) => void; options: readonly Option[]; all: string }) {
  return (
    <select className="form-select filter-select" aria-label={all} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{all}</option>
      {options.map(toOption).map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export interface Column<T> {
  /** Heading; on phones, where each row becomes a small record, the label beside the value. */
  head: string;
  cell: (row: T, index: number) => ReactNode;
  /** lead: names the row. num: right-aligned figures. thumb: picture. actions: buttons. */
  kind?: 'lead' | 'num' | 'thumb' | 'actions';
}

export function DataTable<T extends { id: string }>({
  rows,
  columns,
  empty,
  rowClass,
}: {
  rows: T[];
  columns: Column<T>[];
  empty: ReactNode;
  rowClass?: (row: T) => string;
}) {
  const hasThumb = columns.some((c) => c.kind === 'thumb');
  return (
    <div className="table-responsive">
      <table className={`table admin-table${hasThumb ? ' has-thumb' : ''}`}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.head} scope="col" className={c.kind && `cell-${c.kind}`}>
                {c.kind === 'thumb' || c.kind === 'actions' ? <span className="visually-hidden">{c.head}</span> : c.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.id} className={rowClass?.(row)}>
              {columns.map((c) => (
                <td key={c.head} className={c.kind && `cell-${c.kind}`} data-label={c.head}>
                  <div className="cell">{c.cell(row, i)}</div>
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="cell-empty">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  return (
    <div className="admin-pagination">
      <span>
        {pages === 1 ? `${total} in total` : `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} of ${total}`}
      </span>
      {pages > 1 && (
        <div className="d-flex gap-2">
          <button type="button" className="btn btn-sm btn-row" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            Previous
          </button>
          <button type="button" className="btn btn-sm btn-row" disabled={page >= pages} onClick={() => onPage(page + 1)}>
            Next
          </button>
        </div>
      )}
    </div>
  );
}

/** The panel every list page uses: filters (children), rows, page buttons, and the loading, error and empty states. */
export function ListPanel<T extends { id: string }>({
  list,
  columns,
  empty,
  rowClass,
  children,
}: {
  list: ReturnType<typeof useAdminList<T>>;
  columns: Column<T>[];
  empty: string;
  rowClass?: (row: T) => string;
  children?: ReactNode;
}) {
  return (
    <section className="admin-panel is-list" aria-busy={list.isFetching}>
      <div className="admin-toolbar">{children}</div>
      {list.isError && <QueryError error={list.error} onRetry={() => void list.refetch()} />}
      {list.isLoading && <Loading />}
      {list.data && (
        <div className={list.isPlaceholderData ? 'is-stale' : undefined}>
          <DataTable
            rows={list.data.data}
            columns={columns}
            rowClass={rowClass}
            empty={
              <>
                {empty}
                {list.q && (
                  <button type="button" className="btn btn-sm btn-row" onClick={() => list.setQ('')}>
                    Clear search
                  </button>
                )}
              </>
            }
          />
          <Pagination page={list.page} pageSize={list.pageSize} total={list.data.total} onPage={list.setPage} />
        </div>
      )}
    </section>
  );
}

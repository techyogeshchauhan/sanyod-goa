import { useQuery } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { SearchHit, SearchKind } from '@shared/types/admin';
import { useAdminAuth } from './AdminAuth';
import { adminApi } from './api';
import { allowed, NAV, type LinkState } from './nav';
import { AdminModal, errorMessage, StatusBadge } from './ui';

const KIND: Record<SearchKind, { group: string; icon: string; to: (h: SearchHit) => string; state?: (h: SearchHit) => LinkState }> = {
  user: { group: 'Users', icon: 'fas fa-user', to: (h) => `/admin/users/${h.id}` },
  payment: { group: 'Payments', icon: 'fas fa-money-check-alt', to: (h) => `/admin/payments?open=${h.id}` },
  order: { group: 'Book orders', icon: 'fas fa-truck', to: () => '/admin/orders', state: (h) => ({ q: h.find }) },
  booking: { group: 'Event bookings', icon: 'fas fa-ticket-alt', to: () => '/admin/bookings', state: (h) => ({ q: h.find }) },
  consultation: { group: 'Consultations', icon: 'fas fa-stethoscope', to: () => '/admin/consultations', state: (h) => ({ q: h.find }) },
  message: { group: 'Messages', icon: 'fas fa-envelope', to: () => '/admin/messages', state: (h) => ({ q: h.find }) },
  guidance: { group: 'Messages', icon: 'fas fa-envelope', to: () => '/admin/messages', state: (h) => ({ q: h.find, tab: 'guidance' }) },
  book: { group: 'On the website', icon: 'fas fa-book', to: () => '/admin/books', state: (h) => ({ q: h.find }) },
  course: { group: 'On the website', icon: 'fas fa-play-circle', to: () => '/admin/courses', state: (h) => ({ q: h.find }) },
  event: { group: 'On the website', icon: 'fas fa-calendar-alt', to: () => '/admin/events', state: (h) => ({ q: h.find }) },
  doctor: { group: 'On the website', icon: 'fas fa-user-md', to: () => '/admin/doctors', state: (h) => ({ q: h.find }) },
  topic: { group: 'On the website', icon: 'fas fa-om', to: () => '/admin/topics', state: (h) => ({ tab: h.detail.toLowerCase() }) },
  article: { group: 'On the website', icon: 'fas fa-file-alt', to: () => '/admin/articles', state: (h) => ({ q: h.find }) },
};

interface Row {
  key: string;
  group: string;
  icon: string;
  title: string;
  detail?: string;
  status?: string;
  to: string;
  state?: LinkState;
}

/** Pages of the panel and their "Add …" dialogs whose name or other words contain every typed word. */
function pages(q: string, isSuper: boolean): Row[] {
  const typed = q.toLowerCase().split(/\s+/).filter(Boolean);
  const has = (text: string) => typed.every((w) => text.toLowerCase().includes(w));
  return NAV.flatMap(({ section, items }) =>
    items
      .filter((i) => allowed(i, isSuper))
      .flatMap((i) => [
        ...(has(`${i.label} ${i.words ?? ''}`) ? [{ key: i.to, group: 'Pages', icon: i.icon, title: i.label, detail: section, to: i.to }] : []),
        ...(i.add && typed.length > 0 && has(i.add) ? [{ key: `${i.to}+`, group: 'Pages', icon: 'fas fa-plus', title: i.add, detail: i.label, to: i.to, state: { add: true } }] : []),
      ]),
  );
}

/** Finds a page, a customer, an order or anything else in the panel (Ctrl K). */
export function SearchDialog({ onClose }: { onClose: () => void }) {
  const { admin } = useAdminAuth();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    const id = window.setTimeout(() => setQ(text.trim()), 250);
    return () => window.clearTimeout(id);
  }, [text]);

  const search = useQuery({ queryKey: ['admin', 'search', q], queryFn: () => adminApi.get<SearchHit[]>('/search', { q }), enabled: q.length > 1, staleTime: 10_000 });
  const waiting = text.trim().length > 1 && (q !== text.trim() || search.isFetching);
  const found: Row[] = (q.length > 1 && q === text.trim() && search.data ? search.data : []).map((h) => ({
    key: `${h.kind}-${h.id}`,
    group: KIND[h.kind].group,
    icon: KIND[h.kind].icon,
    title: h.title,
    detail: h.detail,
    status: h.status,
    to: KIND[h.kind].to(h),
    state: KIND[h.kind].state?.(h),
  }));
  const rows = [...pages(text, admin?.role === 'superadmin'), ...found];
  const current = Math.min(at, rows.length - 1);

  const go = (row: Row) => {
    onClose();
    navigate(row.to, { state: row.state ?? null });
  };

  function onKeyDown(e: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && rows.length) {
      e.preventDefault();
      const next = (current + step + rows.length) % rows.length;
      setAt(next);
      document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' });
    }
    const row = rows[current];
    if (e.key === 'Enter' && row) {
      e.preventDefault();
      go(row);
    }
  }

  return (
    <AdminModal title="Search the panel" onClose={onClose}>
      <div className="search-box finder-box">
        <i className="fas fa-search" aria-hidden="true"></i>
        <input
          ref={input}
          type="search"
          className="form-control"
          role="combobox"
          aria-label="Search the panel"
          aria-expanded={rows.length > 0}
          aria-controls={listId}
          aria-activedescendant={rows.length ? `${listId}-${current}` : undefined}
          placeholder="Name, email, phone, order, transaction ID, title or page"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setAt(0);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      <div className="finder" id={listId} role="listbox" aria-label="Results">
        {rows.map((row, i) => (
          <div key={row.key} role="presentation">
            {row.group !== rows[i - 1]?.group && (
              <h3 role="presentation">{row.group}</h3>
            )}
            <button type="button" id={`${listId}-${i}`} role="option" aria-selected={i === current} tabIndex={-1} onMouseMove={() => setAt(i)} onClick={() => go(row)}>
              <i className={`${row.icon} fa-fw`} aria-hidden="true"></i>
              <span>
                {row.title}
                {row.detail && <small>{row.detail}</small>}
              </span>
              {row.status && <StatusBadge status={row.status} />}
            </button>
          </div>
        ))}
      </div>
      <p className="finder-note" role="status">
        {search.isError ? errorMessage(search.error) : waiting ? 'Searching…' : rows.length === 0 ? `Nothing found for "${text.trim()}".` : ''}
      </p>
    </AdminModal>
  );
}

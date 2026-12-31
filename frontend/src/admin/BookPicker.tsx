import { useQuery } from '@tanstack/react-query';
import type { AdminBook } from '@shared/types/admin';
import { adminApi } from './api';

/** Books a course is based on, in the order they were added. */
export function BookPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const { data } = useQuery({ queryKey: ['admin', 'books', 'all'], queryFn: () => adminApi.list<AdminBook>('/books', { pageSize: 200 }) });
  const byId = new Map(data?.data.map((b) => [b.id, b]));
  return (
    <>
      {value.map((id) => {
        const book = byId.get(id);
        return (
          <span key={id} className="picked">
            <span>
              {book?.title ?? (data ? 'Removed book' : 'Loading…')}
              {book && !book.isPublished && <span className="text-muted"> (draft: not shown on the course page)</span>}
              {book && book.awards.length > 0 && <small>{book.awards.map((a) => a.name).join(', ')}</small>}
            </span>
            <button type="button" className="btn btn-sm btn-icon is-danger" title="Remove the book" aria-label={`Remove ${book?.title ?? 'the book'}`} onClick={() => onChange(value.filter((x) => x !== id))}>
              <i className="fas fa-times" aria-hidden="true"></i>
            </button>
          </span>
        );
      })}
      <select className="form-select" aria-label="Add a book" value="" onChange={(e) => e.target.value && onChange([...value, e.target.value])}>
        <option value="">Add a book…</option>
        {data?.data.filter((b) => !value.includes(b.id)).map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
      </select>
    </>
  );
}

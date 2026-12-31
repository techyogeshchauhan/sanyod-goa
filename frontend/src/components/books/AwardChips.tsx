import type { Award } from '@shared/types/catalog';

/** Prizes a book has won, e.g. "Literature Prize · 2024". */
export function AwardChips({ awards, className = '' }: { awards: Award[]; className?: string }) {
  if (!awards.length) return null;
  return (
    <div className={`d-flex gap-2 flex-wrap award-chips ${className}`}>
      {awards.map((a, i) => (
        <span className="chip gold" key={i}>
          <i className="fas fa-award"></i> {a.name}
          {a.year ? ` · ${a.year}` : ''}
        </span>
      ))}
    </div>
  );
}

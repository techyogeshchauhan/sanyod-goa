import { useState } from 'react';
import type { Award } from '@shared/types/catalog';

interface Row {
  hi: string;
  en: string;
  year: string;
}

/** Prizes of a book. Each needs a name in at least one language; empty rows are not saved. */
export function useAwards(saved: Award[] = []) {
  const [rows, setRows] = useState<Row[]>(() =>
    saved.map((a) => ({ hi: a.i18n?.hi?.name ?? '', en: a.i18n?.en?.name ?? (a.i18n ? '' : a.name), year: a.year ? String(a.year) : '' })),
  );
  const filled = rows.map((r) => ({ hi: r.hi.trim(), en: r.en.trim(), year: r.year.trim() })).filter((r) => r.hi || r.en || r.year);
  return {
    rows,
    setRows,
    /** Form value: the plain name (English, else Hindi), the year and both names. */
    value: filled.map((r) => ({ name: r.en || r.hi, year: r.year, i18n: { ...(r.hi && { hi: { name: r.hi } }), ...(r.en && { en: { name: r.en } }) } })),
  };
}

export function AwardsInput({ awards, errors }: { awards: ReturnType<typeof useAwards>; errors: Record<string, string> }) {
  const { rows, setRows } = awards;
  const set = (i: number, k: keyof Row) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const { value } = e.target;
    setRows((all) => all.map((r, n) => (n === i ? { ...r, [k]: value } : r)));
  };
  const messages = [...new Set(Object.entries(errors).filter(([k]) => k.startsWith('awards')).map(([, v]) => v))];
  return (
    <>
      {rows.map((r, i) => (
        <div className="d-flex gap-2 mb-2" key={i}>
          <input className="form-control" lang="hi" value={r.hi} onChange={set(i, 'hi')} placeholder="पुरस्कार का नाम" aria-label={`Award ${i + 1}, name in Hindi`} />
          <input className="form-control" lang="en" value={r.en} onChange={set(i, 'en')} placeholder="Name in English" aria-label={`Award ${i + 1}, name in English`} />
          <input className="form-control" inputMode="numeric" value={r.year} onChange={set(i, 'year')} placeholder="Year" aria-label={`Award ${i + 1}, year`} style={{ maxWidth: 90 }} />
          <button type="button" className="btn btn-outline-danger" title="Remove the award" onClick={() => setRows((all) => all.filter((_, n) => n !== i))}>
            <i className="fas fa-times"></i>
          </button>
        </div>
      ))}
      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setRows((all) => [...all, { hi: '', en: '', year: '' }])}>
        <i className="fas fa-plus"></i> Add award
      </button>
      {messages.map((m) => <div className="invalid-feedback d-block" key={m}>{m}</div>)}
    </>
  );
}

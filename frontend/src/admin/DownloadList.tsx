import { useState } from 'react';
import { addDays, indiaDay } from '@shared/utils/dates';
import type { ExportKind } from '@shared/types/admin';
import { adminApi, type ListParams } from './api';
import { shortDay } from './charts';
import { Check, Field, FormActions } from './form';
import { AdminModal, capitalize, errorMessage, toast } from './ui';

type Days = { from?: string; to?: string };

/** Ready-made periods. The financial year runs from April to March. */
function periods(today = indiaDay()): { label: string; days: Days }[] {
  const month = `${today.slice(0, 7)}-01`;
  const lastMonth = `${addDays(month, -1).slice(0, 7)}-01`;
  const year = Number(today.slice(0, 4)) - (today.slice(5) < '04-01' ? 1 : 0);
  return [
    { label: 'This month', days: { from: month, to: today } },
    { label: 'Last month', days: { from: lastMonth, to: addDays(month, -1) } },
    { label: `This financial year (from April ${year})`, days: { from: `${year}-04-01`, to: today } },
    { label: `Last financial year (April ${year - 1} to March ${year})`, days: { from: `${year - 1}-04-01`, to: `${year}-03-31` } },
    { label: 'Everything', days: {} },
  ];
}

const NAME: Record<ExportKind, string> = { payments: 'payments', orders: 'book orders', bookings: 'event bookings', consultations: 'consultation requests', users: 'users' };

/** Button in the page heading: the list as a file for Excel. */
export function DownloadList({ kind, list, filters = {} }: { kind: ExportKind; list: { q: string; status: string }; filters?: ListParams }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-secondary" onClick={() => setOpen(true)}>
        <i className="fas fa-download" aria-hidden="true"></i> Download
      </button>
      {open && <DownloadDialog kind={kind} shown={{ q: list.q || undefined, status: list.status || undefined, ...filters }} onClose={() => setOpen(false)} />}
    </>
  );
}

function DownloadDialog({ kind, shown, onClose }: { kind: ExportKind; shown: ListParams; onClose: () => void }) {
  const [choices] = useState(() => periods());
  const [choice, setChoice] = useState(0);
  const [own, setOwn] = useState<Required<Days>>({ from: '', to: '' });
  const [filtered, setFiltered] = useState(false);
  const [busy, setBusy] = useState(false);
  const isOwn = choice === choices.length;
  const wrong = isOwn && (!own.from || !own.to || own.to < own.from);
  const filterText = [shown.status && capitalize(String(shown.status)), shown.q && `"${shown.q}"`, (shown.itemType || shown.eventId) && 'the chosen item'].filter(Boolean).join(', ');

  async function download() {
    setBusy(true);
    try {
      await adminApi.download(kind, { ...(filtered ? shown : {}), ...(isOwn ? own : choices[choice]?.days) });
      toast('File downloaded');
      onClose();
    } catch (err) {
      toast(errorMessage(err), 'error');
      setBusy(false);
    }
  }

  return (
    <AdminModal title={`Download ${NAME[kind]}`} size="sm" onClose={onClose} footer={<FormActions save="Download file" busy={busy} disabled={wrong} onCancel={onClose} onSave={() => void download()} />}>
      <fieldset className="choices">
        <legend className="form-label">{kind === 'users' ? 'Registered' : 'Received'}</legend>
        {[...choices.map((c) => c.label), 'Other days'].map((label, i) => (
          <label key={label} className="form-check">
            <input type="radio" className="form-check-input" name="period" checked={choice === i} onChange={() => setChoice(i)} />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      {isOwn && (
        <div className="row g-3 mt-0">
          <Field className="col-6" label="From">
            <input type="date" className="form-control" value={own.from} max={own.to || undefined} onChange={(e) => setOwn((s) => ({ ...s, from: e.target.value }))} />
          </Field>
          <Field className="col-6" label="To" error={own.from && own.to && own.to < own.from ? `Before ${shortDay(own.from)}` : undefined}>
            <input type="date" className="form-control" value={own.to} min={own.from || undefined} onChange={(e) => setOwn((s) => ({ ...s, to: e.target.value }))} />
          </Field>
        </div>
      )}
      {filterText && <Check className="mt-3" label={`Only what the list shows now: ${filterText}`} checked={filtered} onChange={(e) => setFiltered(e.target.checked)} />}
      <p className="form-text mt-3 mb-0">
        A CSV file for Excel or Google Sheets. It holds personal data of customers: keep it safe. Each download is noted in the activity log.
      </p>
    </AdminModal>
  );
}

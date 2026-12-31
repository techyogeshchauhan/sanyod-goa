import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { AdminKpis, KpiRange, KpiTotals, SaleSource } from '@shared/types/admin';
import { grouped } from '@/utils/format';
import { adminApi } from './api';
import { BarChart, dayText, fullDay, shortDay } from './charts';
import { money, QueryError } from './ui';

export const RANGES: { value: KpiRange; label: string; long: string }[] = [
  { value: '7d', label: '7 days', long: 'last 7 days' },
  { value: '30d', label: '30 days', long: 'last 30 days' },
  { value: '90d', label: '3 months', long: 'last 13 weeks' },
  { value: '12m', label: '12 months', long: 'last 12 months' },
];

export const useKpis = (range: KpiRange) =>
  useQuery({
    queryKey: ['admin', 'kpis', range],
    queryFn: () => adminApi.get<AdminKpis>('/kpis', { range }),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });

const wholeRupees = (paise: number) => money(Math.round(paise / 100) * 100);
/** Axis labels: ₹500, ₹20k, ₹1.5 L (lakh), ₹2 Cr (crore). */
function shortRupees(rupees: number): string {
  for (const [size, unit] of [[1e7, ' Cr'], [1e5, ' L'], [1e3, 'k']] as const) if (rupees >= size) return `₹${+(rupees / size).toFixed(2)}${unit}`;
  return `₹${rupees}`;
}
function hoursText(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${+hours.toFixed(1)} h`;
  return `${+(hours / 24).toFixed(1)} days`;
}

type Kpi = {
  key: keyof KpiTotals;
  label: string;
  /** What exactly is counted. */
  help: string;
  text: (value: number) => string;
  /** In the chart, where nothing was measured. */
  none: string;
  /** Value to draw and its axis label. */
  plot: (value: number) => number;
  axis: (n: number) => string;
  lowerIsBetter?: boolean;
};

const same = (n: number) => n;
const KPIS: Kpi[] = [
  {
    key: 'revenue',
    label: 'Revenue',
    help: 'Approved payments for books and courses, and confirmed programme bookings, on the day they were accepted.',
    text: wholeRupees,
    none: 'Nothing sold',
    plot: (paise) => paise / 100,
    axis: shortRupees,
  },
  { key: 'sales', label: 'Sales', help: 'Accepted purchases. Free access and free programmes are not counted.', text: grouped, none: 'Nothing sold', plot: same, axis: grouped },
  { key: 'averageSale', label: 'Average sale', help: 'Revenue divided by the number of sales.', text: wholeRupees, none: 'Nothing sold', plot: (paise) => paise / 100, axis: shortRupees },
  { key: 'newUsers', label: 'New registrations', help: 'People who made an account on the website.', text: grouped, none: 'Nobody', plot: same, axis: grouped },
  { key: 'visits', label: 'Website visits', help: 'Each browser counts once a day.', text: grouped, none: 'Nobody', plot: same, axis: grouped },
  {
    key: 'reviewHours',
    label: 'Time to review a payment',
    help: 'From the moment a customer pays until it is approved or rejected. Half of the payments were faster than this.',
    text: hoursText,
    none: 'No payment was reviewed',
    plot: same,
    axis: (n) => `${grouped(n)} h`,
    lowerIsBetter: true,
  },
];

/** "+12% from ₹1,20,000", green when it got better and red when it got worse. */
function Change({ kpi, now, before }: { kpi: Kpi; now: number | null; before: number | null }) {
  if (before === null || now === null) return <span className="kpi-change">Nothing to compare with yet</span>;
  const percent = before ? Math.round(((now - before) / before) * 100) : null;
  if (now === before || percent === 0) return <span className="kpi-change">Same as before</span>;
  const up = now > before;
  const amount = percent === null ? 'Up' : Math.abs(percent) >= 1000 ? `${Math.round(now / before)} times` : `${up ? '+' : '−'}${Math.abs(percent)}%`;
  return (
    <span className={`kpi-change ${up === !kpi.lowerIsBetter ? 'is-better' : 'is-worse'}`}>
      <i className={`fas fa-arrow-${up ? 'up' : 'down'}`} aria-hidden="true"></i>
      <strong>{amount}</strong> from {kpi.text(before)}
    </span>
  );
}

/** Tiny bars beside a figure: only the shape. The chart below has the values. */
function Spark({ values }: { values: number[] }) {
  const top = Math.max(...values) || 1;
  return (
    <span className="kpi-spark" aria-hidden="true">
      {values.map((v, i) => (
        <i key={i} style={{ height: v ? `max(2px, ${(v / top) * 100}%)` : 0 }}></i>
      ))}
    </span>
  );
}

/** The six key figures. The chosen one fills the chart below them. */
export function KpiStrip({ data, value, onChange, panelId }: { data?: AdminKpis; value: keyof KpiTotals; onChange: (key: keyof KpiTotals) => void; panelId: string }) {
  return (
    <div className="kpis" role="tablist" aria-label="Key figures">
      {KPIS.map((kpi) => {
        const now = data?.now[kpi.key] ?? null;
        return (
          <button key={kpi.key} type="button" role="tab" aria-selected={kpi.key === value} aria-controls={panelId} onClick={() => onChange(kpi.key)}>
            <span className="kpi-label">{kpi.label}</span>
            <span className="kpi-value">{!data ? '\u00a0' : now === null ? '—' : kpi.text(now)}</span>
            {data ? <Change kpi={kpi} now={now} before={data.before[kpi.key]} /> : <span className="kpi-change">&nbsp;</span>}
            {data && <Spark values={data.periods.map((p) => p[kpi.key] ?? 0)} />}
          </button>
        );
      })}
    </div>
  );
}

const span = ({ from, to }: { from: string; to: string }) => (from === to ? fullDay(from) : `${shortDay(from)} to ${dayText(to, { day: 'numeric', month: 'short', year: 'numeric' })}`);
const TICKS = { day: shortDay, week: shortDay, month: (day: string) => dayText(day, { month: 'short' }) };

export function KpiChart({ id, data, error, onRetry, value }: { id: string; data?: AdminKpis; error: unknown; onRetry: () => void; value: keyof KpiTotals }) {
  const kpi = KPIS.find((k) => k.key === value) as Kpi;
  const range = RANGES.find((r) => r.value === data?.range);
  const heading = useId();
  let body: ReactNode = <div className="bars-wait" />;
  if (error && !data) body = <QueryError error={error} onRetry={onRetry} />;
  if (data) {
    const name = (p: AdminKpis['periods'][number]) => (data.unit === 'month' ? dayText(p.from, { month: 'long', year: 'numeric' }) : span(p));
    body = (
      <>
        <BarChart
          label={`${kpi.label}, ${range?.long}`}
          tickEvery={data.unit === 'week' ? 3 : data.range === '30d' ? 7 : 1}
          axis={kpi.axis}
          bars={data.periods.map((p) => {
            const v = p[kpi.key];
            return {
              key: p.from,
              tick: TICKS[data.unit](p.from),
              title: name(p),
              parts: [{ value: v ? kpi.plot(v) : 0, tone: 'main' as const }],
              tip: <strong>{v ? kpi.text(v) : kpi.none}</strong>,
            };
          })}
        />
        <details className="mt-3">
          <summary className="small">Show all figures as a table</summary>
          <div className="table-responsive bars-table">
            <table className="table admin-table mb-0">
              <thead>
                <tr>
                  <th scope="col">{data.unit === 'day' ? 'Day' : data.unit === 'week' ? 'Week' : 'Month'}</th>
                  {KPIS.map((k) => (
                    <th key={k.key} scope="col" className="cell-num">
                      {k.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...data.periods].reverse().map((p) => (
                  <tr key={p.from}>
                    <td data-label="Time" className="text-nowrap">
                      {name(p)}
                    </td>
                    {KPIS.map((k) => {
                      const v = p[k.key];
                      return (
                        <td key={k.key} data-label={k.label} className="cell-num">
                          {v === null ? '—' : k.text(v)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </>
    );
  }
  return (
    <section className="admin-panel kpi-chart" id={id} role="tabpanel" aria-labelledby={heading}>
      <h2 id={heading}>
        {kpi.label}
        {range && `, ${range.long}`}
      </h2>
      <p>
        {kpi.help}
        {data && ` Compared with ${span(data.before)}.`}
      </p>
      {body}
    </section>
  );
}

const SOURCE: Record<SaleSource, { label: string; to: string }> = {
  book_pdf: { label: 'Book PDFs', to: '/admin/payments' },
  book_hardcopy: { label: 'Hard copies', to: '/admin/orders' },
  course: { label: 'Courses', to: '/admin/payments' },
  programme: { label: 'Programmes', to: '/admin/bookings' },
};

/** Where the revenue of the period comes from. */
export function RevenueSources({ data }: { data?: AdminKpis }) {
  const top = Math.max(1, ...(data?.sources.map((s) => s.revenue) ?? []));
  return (
    <section className="admin-panel">
      <h2>Where the money comes from</h2>
      <ul className="sources">
        {data?.sources.map((s) => (
          <li key={s.source}>
            <Link to={SOURCE[s.source].to}>{SOURCE[s.source].label}</Link>
            <span className="sources-value">
              {wholeRupees(s.revenue)}
              <small>{s.sales === 1 ? '1 sale' : `${grouped(s.sales)} sales`}</small>
            </span>
            <i aria-hidden="true">
              <b style={{ width: `${(s.revenue / top) * 100}%` }}></b>
            </i>
          </li>
        ))}
      </ul>
      {data && (
        <p className="form-text mb-0">
          Since the start: {wholeRupees(data.allTime.revenue)} from {grouped(data.allTime.sales)} sales.
        </p>
      )}
    </section>
  );
}

const PAGE = { book: '/admin/books', course: '/admin/courses', programme: '/admin/events' } as const;
const KIND = { book: 'Book', course: 'Course', programme: 'Programme' } as const;

export function BestSellers({ data }: { data?: AdminKpis }) {
  return (
    <section className="admin-panel">
      <h2>Best sellers</h2>
      {data?.top.length === 0 && <p className="form-text mb-0">Nothing was sold in this time.</p>}
      <ol className="sellers">
        {data?.top.map((t) => (
          <li key={t.id}>
            <Link to={PAGE[t.kind]} state={{ q: t.title }}>
              {t.title}
            </Link>
            <small>
              {KIND[t.kind]}, {t.sales === 1 ? '1 sale' : `${grouped(t.sales)} sales`}
            </small>
            <span>{wholeRupees(t.revenue)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

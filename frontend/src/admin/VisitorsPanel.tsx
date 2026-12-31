import { useState, type KeyboardEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { AdminVisits, VisitorDay } from '@shared/types/admin';
import { grouped } from '@/utils/format';
import { adminApi } from './api';
import { Loading, QueryError } from './ui';

const DAYS = 30;
const dayText = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00`).toLocaleDateString('en-IN', options);
const shortDay = (day: string) => dayText(day, { day: 'numeric', month: 'short' });
const fullDay = (day: string) => dayText(day, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
const returning = (d: VisitorDay) => d.visitors - d.newVisitors;

/** Round axis values (steps of 1, 2 or 5 times a power of ten) from 0 to at least `max`. */
function axisTicks(max: number): number[] {
  const rough = Math.max(1, max / 4);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough) ?? rough;
  return Array.from({ length: Math.max(1, Math.ceil(max / step)) + 1 }, (_, i) => i * step);
}

function Chart({ days }: { days: VisitorDay[] }) {
  const [active, setActive] = useState<number | null>(null);
  const ticks = axisTicks(Math.max(...days.map((d) => d.visitors)));
  const top = ticks[ticks.length - 1] ?? 1;
  const height = (n: number) => `${(n / top) * 100}%`;
  const last = days.length - 1;
  const shown = active === null ? undefined : days[active];

  function onKeyDown(e: KeyboardEvent) {
    const at = active ?? last;
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setActive(Math.min(last, Math.max(0, to)));
  }

  return (
    <div className="visits-chart">
      <div className="visits-axis" aria-hidden="true">
        {ticks.map((n) => <span key={n} style={{ bottom: height(n) }}>{grouped(n)}</span>)}
      </div>
      <div
        className="visits-plot"
        role="group"
        tabIndex={0}
        aria-label="Visitors per day. Use the left and right arrow keys to read each day."
        onKeyDown={onKeyDown}
        onFocus={() => setActive((i) => i ?? last)}
        onBlur={() => setActive(null)}
        onMouseLeave={() => setActive(null)}
      >
        {ticks.map((n) => <i key={n} className="visits-grid" style={{ bottom: height(n) }}></i>)}
        {days.map((d, i) => (
          <div key={d.day} className={`visits-day${i === active ? ' active' : ''}`} onMouseEnter={() => setActive(i)}>
            {d.newVisitors > 0 && <i className="visits-bar new" style={{ height: height(d.newVisitors) }}></i>}
            {returning(d) > 0 && <i className="visits-bar back" style={{ height: height(returning(d)) }}></i>}
            {(last - i) % 7 === 0 && <span className="visits-date" aria-hidden="true">{shortDay(d.day)}</span>}
          </div>
        ))}
        <div className="visits-tip-area" role="status">
          {shown && active !== null && (
            <div className={`visits-tip${active > days.length / 2 ? ' left' : ''}`} style={{ left: `${((active + 0.5) / days.length) * 100}%` }}>
              <div className="visits-tip-day">{fullDay(shown.day)}</div>
              <div><strong>{grouped(shown.visitors)}</strong> {shown.visitors === 1 ? 'visitor' : 'visitors'}</div>
              <div><i className="visits-key new"></i><strong>{grouped(shown.newVisitors)}</strong> new</div>
              <div><i className="visits-key back"></i><strong>{grouped(returning(shown))}</strong> returning</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Dashboard: visitors of the last 30 days. */
export function VisitorsPanel() {
  const { data, error, refetch } = useQuery({ queryKey: ['admin', 'visits'], queryFn: () => adminApi.get<AdminVisits>(`/visits?days=${DAYS}`) });
  const today = data?.days[data.days.length - 1];
  return (
    <div className="admin-panel">
      <h5>
        <i className="fas fa-chart-bar text-admin me-2"></i>Visitors, last {DAYS} days
      </h5>
      {error && !data ? <QueryError error={error} onRetry={() => void refetch()} /> : !data || !today ? <Loading /> : (
        <>
          <dl className="visits-figures">
            <div><dt>Total, as shown on the site</dt><dd>{grouped(data.total)}</dd></div>
            <div><dt>Today so far</dt><dd>{grouped(today.visitors)}</dd></div>
            <div><dt>New in {DAYS} days</dt><dd>{grouped(data.days.reduce((sum, d) => sum + d.newVisitors, 0))}</dd></div>
          </dl>
          <div className="visits-legend" aria-hidden="true">
            <span><i className="visits-key new"></i>New</span>
            <span><i className="visits-key back"></i>Returning</span>
          </div>
          <Chart days={data.days} />
          <details className="mt-3">
            <summary className="small">Show as a table</summary>
            <div className="table-responsive visits-table">
              <table className="table admin-table mb-0">
                <thead>
                  <tr><th>Day</th><th className="text-end">Visitors</th><th className="text-end">New</th><th className="text-end">Returning</th></tr>
                </thead>
                <tbody>
                  {[...data.days].reverse().map((d) => (
                    <tr key={d.day}>
                      <td className="text-nowrap">{dayText(d.day, { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                      <td className="text-end">{grouped(d.visitors)}</td>
                      <td className="text-end">{grouped(d.newVisitors)}</td>
                      <td className="text-end">{grouped(returning(d))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <p className="small text-muted mt-3 mb-0">Each browser counts once a day. The same person on a phone and a computer counts as two.</p>
        </>
      )}
    </div>
  );
}

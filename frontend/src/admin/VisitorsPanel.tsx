import { useQuery } from '@tanstack/react-query';
import type { AdminVisits, VisitorDay } from '@shared/types/admin';
import { grouped } from '@/utils/format';
import { adminApi } from './api';
import { BarChart, dayText, fullDay, shortDay } from './charts';
import { Loading, QueryError } from './ui';

const DAYS = 30;
const returning = (d: VisitorDay) => d.visitors - d.newVisitors;

const toBar = (d: VisitorDay) => ({
  key: d.day,
  tick: shortDay(d.day),
  title: fullDay(d.day),
  parts: [
    { value: returning(d), tone: 'back' as const },
    { value: d.newVisitors, tone: 'new' as const },
  ],
  tip: (
    <>
      <div>
        <strong>{grouped(d.visitors)}</strong> {d.visitors === 1 ? 'visitor' : 'visitors'}
      </div>
      <div>
        <i className="bars-key new"></i>
        <strong>{grouped(d.newVisitors)}</strong> new
      </div>
      <div>
        <i className="bars-key back"></i>
        <strong>{grouped(returning(d))}</strong> returning
      </div>
    </>
  ),
});

/** Dashboard: visitors of the last 30 days. */
export function VisitorsPanel() {
  const { data, error, refetch } = useQuery({ queryKey: ['admin', 'visits'], queryFn: () => adminApi.get<AdminVisits>(`/visits?days=${DAYS}`) });
  const today = data?.days[data.days.length - 1];
  return (
    <section className="admin-panel">
      <h2>Visitors, last {DAYS} days</h2>
      {error && !data ? (
        <QueryError error={error} onRetry={() => void refetch()} />
      ) : !data || !today ? (
        <Loading />
      ) : (
        <>
          <dl className="visits-figures">
            <div>
              <dt>Total, as shown on the site</dt>
              <dd>{grouped(data.total)}</dd>
            </div>
            <div>
              <dt>Today so far</dt>
              <dd>{grouped(today.visitors)}</dd>
            </div>
            <div>
              <dt>New in {DAYS} days</dt>
              <dd>{grouped(data.days.reduce((sum, d) => sum + d.newVisitors, 0))}</dd>
            </div>
          </dl>
          <div className="bars-legend" aria-hidden="true">
            <span>
              <i className="bars-key new"></i>New
            </span>
            <span>
              <i className="bars-key back"></i>Returning
            </span>
          </div>
          <BarChart label="Visitors per day" bars={data.days.map(toBar)} tickEvery={7} axis={grouped} />
          <details className="mt-3">
            <summary className="small">Show as a table</summary>
            <div className="table-responsive bars-table">
              <table className="table admin-table mb-0">
                <thead>
                  <tr>
                    <th scope="col">Day</th>
                    <th scope="col" className="cell-num">Visitors</th>
                    <th scope="col" className="cell-num">New</th>
                    <th scope="col" className="cell-num">Returning</th>
                  </tr>
                </thead>
                <tbody>
                  {[...data.days].reverse().map((d) => (
                    <tr key={d.day}>
                      <td data-label="Day">{dayText(d.day, { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                      <td data-label="Visitors" className="cell-num">{grouped(d.visitors)}</td>
                      <td data-label="New" className="cell-num">{grouped(d.newVisitors)}</td>
                      <td data-label="Returning" className="cell-num">{grouped(returning(d))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <p className="form-text mt-3 mb-0">Each browser counts once a day. The same person on a phone and a computer counts as two.</p>
        </>
      )}
    </section>
  );
}

import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { ORDER_STATUSES } from '@shared/constants';
import type { AdminPayment, DashboardStats, KpiRange, KpiTotals, SectionFigures } from '@shared/types/admin';
import { dateTime } from '@/utils/format';
import { useAdminAuth } from '../AdminAuth';
import { adminApi } from '../api';
import { useSections } from '../KeyFigures';
import { BestSellers, KpiChart, KpiStrip, RANGES, RevenueSources, useKpis } from '../KpiPanel';
import { allowed, NAV } from '../nav';
import { DataTable, type Column } from '../table';
import { Loading, money, PageTitle, QueryError, StatusBadge } from '../ui';
import { VisitorsPanel } from '../VisitorsPanel';
import { WORK } from '../work';

const TYPE = { book_pdf: 'Book (PDF)', book_hardcopy: 'Book (hard copy)', course: 'Course' } as const;

const LATEST: Column<AdminPayment>[] = [
  {
    head: 'Order',
    kind: 'lead',
    cell: (p) => (
      <>
        <Link to={`/admin/payments?open=${p.id}`}>{p.orderNumber}</Link>
        <small>{dateTime(p.createdAt)}</small>
      </>
    ),
  },
  { head: 'Customer', cell: (p) => p.user?.name ?? '—' },
  {
    head: 'Item',
    cell: (p) => (
      <>
        {p.itemTitle}
        <small>{TYPE[p.itemType]}</small>
      </>
    ),
  },
  { head: 'Amount', kind: 'num', cell: (p) => money(p.amount) },
  { head: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
];

const waiting = (stats: DashboardStats) => WORK.reduce((n, w) => n + w.count(stats), 0);

/** Everything that waits for a person, counted. */
function Waiting({ stats }: { stats: DashboardStats }) {
  const total = waiting(stats);
  return (
    <>
      <h2>{total === 0 ? 'Nothing is waiting for you' : `${total} ${total === 1 ? 'thing is' : 'things are'} waiting for you`}</h2>
      <ul>
        {WORK.map((w) => {
          const n = w.count(stats);
          return (
            <li key={w.to}>
              <Link to={w.to} state={n > 0 && w.status ? { status: w.status } : null} className={n === 0 ? 'is-clear' : undefined}>
                <span className="tally-count">{n}</span>
                <span className="tally-what">
                  <strong>{w.title}</strong>
                  <span>{n === 0 ? 'All done' : w.detail(stats)}</span>
                </span>
                {n > 0 && <span className="tally-action">{w.action}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Every page of the panel with its live figures and, where it has one, its "Add …" button. */
function AllSections({ stats, figures }: { stats?: DashboardStats; figures?: SectionFigures }) {
  const isSuper = useAdminAuth().admin?.role === 'superadmin';
  return (
    <section className="admin-panel sections">
      <h2>All sections</h2>
      <div className="sections-grid">
        {NAV.map((group) => (
          <div key={group.section}>
            <h3>{group.section}</h3>
            <ul>
              {group.items
                .filter((i) => allowed(i, isSuper))
                .map((i) => {
                  const waiting = stats && i.count ? i.count(stats) : 0;
                  return (
                    <li key={i.to}>
                      <Link to={i.to} className="section-link">
                        <i className={`${i.icon} fa-fw`} aria-hidden="true"></i>
                        <span>
                          <strong>{i.label}</strong>
                          <small>{figures ? i.about(figures) : '\u00a0'}</small>
                        </span>
                      </Link>
                      {waiting > 0 && <span className="count">{waiting} waiting</span>}
                      {i.add && (
                        <Link to={i.to} state={{ add: true }} className="btn btn-sm btn-row">
                          {i.add}
                        </Link>
                      )}
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function DashboardPage() {
  const [range, setRange] = useState<KpiRange>('30d');
  const [kpi, setKpi] = useState<keyof KpiTotals>('revenue');
  const chartId = useId();
  const stats = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: () => adminApi.get<DashboardStats>('/dashboard') });
  const kpis = useKpis(range);
  const sections = useSections();
  const s = stats.data;

  return (
    <>
      <PageTitle title="Dashboard">
        <div className="range" role="radiogroup" aria-label="Time shown in the key figures">
          {RANGES.map((r) => (
            <label key={r.value}>
              <input type="radio" name="range" checked={range === r.value} onChange={() => setRange(r.value)} />
              <span>{r.label}</span>
            </label>
          ))}
        </div>
      </PageTitle>
      <div className="dashboard">
        <div className={`span-all${kpis.isPlaceholderData ? ' is-stale' : ''}`}>
          <KpiStrip data={kpis.data} value={kpi} onChange={setKpi} panelId={chartId} />
        </div>
        <section className={`tally span-side${s && waiting(s) === 0 ? ' is-done' : ''}`}>
          {s ? <Waiting stats={s} /> : stats.error ? <QueryError error={stats.error} onRetry={() => void stats.refetch()} /> : <Loading />}
        </section>
        <div className={`span-main${kpis.isPlaceholderData ? ' is-stale' : ''}`}>
          <KpiChart id={chartId} data={kpis.data} error={kpis.error} onRetry={() => void kpis.refetch()} value={kpi} />
        </div>

        <div className="span-all">
          <AllSections stats={s} figures={sections.data} />
        </div>

        <RevenueSources data={kpis.data} />
        <BestSellers data={kpis.data} />
        <section className="admin-panel is-orders">
          <h2>Hard copy orders</h2>
          <ul className="order-steps">
            {s &&
              ORDER_STATUSES.map((status) => (
                <li key={status}>
                  <Link to="/admin/orders" state={{ status }}>
                    <StatusBadge status={status} tone={status === 'pending' || s.ordersByStatus[status] === 0 ? 'idle' : undefined} />
                    <span>{s.ordersByStatus[status]}</span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>

        <div className="span-half">
          <VisitorsPanel />
        </div>
        <section className="admin-panel is-list span-half">
          <div className="admin-panel-head">
            <h2>Latest payments</h2>
            <Link to="/admin/payments">All payments</Link>
          </div>
          <DataTable rows={s?.recentPayments ?? []} columns={LATEST} empty={s ? 'No payments yet.' : 'Loading…'} />
        </section>
      </div>
    </>
  );
}

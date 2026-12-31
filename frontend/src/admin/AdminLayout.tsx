import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import type { DashboardStats } from '@shared/types/admin';
import { SITE } from '@/config/site';
import { useBodyClass } from '@/hooks/useBodyClass';
import '@/styles/pages/admin.page.css';
import { optimizedSrc } from '@/utils/images';
import { adminApi, setChangeHandler } from './api';
import { useAdminAuth } from './AdminAuth';
import { allowed, NAV, type NavItem } from './nav';
import { SearchDialog } from './SearchDialog';

/** Title + body class shared by every admin screen (login included). */
export function AdminChrome() {
  useBodyClass('page-admin');
  return (
    <Helmet>
      <title>SANYOD admin</title>
    </Helmet>
  );
}

/** The site's mark and name, on the indigo surfaces of the panel. */
export function AdminBrand() {
  return (
    <>
      <img src={optimizedSrc(SITE.logo)} alt="" width={52} height={26} />
      <span>
        {SITE.name} <small>admin</small>
      </span>
    </>
  );
}

const HOME: NavItem = { to: '/admin', icon: 'fas fa-chart-bar', label: 'Dashboard', about: () => '' };

export function AdminLayout() {
  const { admin, logout } = useAdminAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const qc = useQueryClient();
  const { data: stats } = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: () => adminApi.get<DashboardStats>('/dashboard'),
    refetchInterval: 60_000,
  });

  // Counts and key figures follow every change at once, whichever page made it.
  useEffect(() => {
    setChangeHandler(() => {
      for (const key of ['dashboard', 'sections', 'kpis']) void qc.invalidateQueries({ queryKey: ['admin', key] });
    });
    return () => setChangeHandler(null);
  }, [qc]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      e.preventDefault();
      // Not on top of another dialog: what is typed there would be lost. A "Saved" notice is no dialog.
      if (!document.querySelector('.modal, .swal2-modal')) setSearching(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => setOpen(false), [location]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <AdminChrome />
      <a href="#page-wrapper" className="admin-skip">
        Skip to content
      </a>
      <div className="admin-shell">
        <header className="admin-topbar">
          <button className="menu-toggle" type="button" aria-label="Menu" aria-expanded={open} aria-controls="admin-sidebar" onClick={() => setOpen((o) => !o)}>
            <i className={`fas ${open ? 'fa-times' : 'fa-bars'}`} aria-hidden="true"></i>
          </button>
          <Link to="/admin" className="admin-brand">
            <AdminBrand />
          </Link>
          <button className="menu-toggle ms-auto" type="button" aria-label="Search the panel" onClick={() => setSearching(true)}>
            <i className="fas fa-search" aria-hidden="true"></i>
          </button>
        </header>

        <aside className={`admin-sidebar${open ? ' open' : ''}`} id="admin-sidebar">
          <Link to="/admin" className="admin-brand">
            <AdminBrand />
          </Link>
          <button type="button" className="finder-open" onClick={() => setSearching(true)}>
            <i className="fas fa-search" aria-hidden="true"></i>
            Search
            <kbd>Ctrl K</kbd>
          </button>
          <nav aria-label="Admin">
            {[{ section: '', items: [HOME] }, ...NAV].map((group) => (
              <div key={group.section} className="nav-group">
                {group.section && <h2>{group.section}</h2>}
                {group.items
                  .filter((i) => allowed(i, admin?.role === 'superadmin'))
                  .map((item) => {
                    const n = stats && item.count ? item.count(stats) : 0;
                    return (
                      <NavLink key={item.to} to={item.to} end={item.to === '/admin'}>
                        <i className={item.icon} aria-hidden="true"></i>
                        {item.label}
                        {n > 0 && (
                          <span className="count">
                            {n}
                            <span className="visually-hidden"> waiting</span>
                          </span>
                        )}
                      </NavLink>
                    );
                  })}
              </div>
            ))}
          </nav>
          <div className="admin-account">
            <p>
              <strong>{admin?.name || admin?.username}</strong>
              {admin?.role === 'superadmin' ? 'Super admin' : 'Admin'}
            </p>
            <div>
              <NavLink to="/admin/account">My Password</NavLink>
              <a href="/" target="_blank" rel="noopener">
                View site
              </a>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  navigate('/admin/login', { replace: true });
                }}
              >
                Logout
              </button>
            </div>
          </div>
        </aside>
        {open && <div className="admin-backdrop" aria-hidden="true" onClick={() => setOpen(false)} />}

        <main id="page-wrapper" tabIndex={-1}>
          {/* A link that hands something over starts the page afresh, even from the same page. */}
          <Outlet key={location.state ? location.key : location.pathname} />
        </main>
      </div>
      {searching && <SearchDialog onClose={() => setSearching(false)} />}
    </>
  );
}

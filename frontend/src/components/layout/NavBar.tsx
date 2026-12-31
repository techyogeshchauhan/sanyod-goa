import Collapse from 'bootstrap/js/dist/collapse';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Avatar } from '@/components/ui';
import { SITE } from '@/config/site';
import { LanguageSwitch } from '@/components/layout/LanguageSwitch';
import { useLinkText, useMenu } from '@/components/layout/useMenu';
import { useScrollY } from '@/hooks/useScrollY';
import { useAuth } from '@/providers/AuthProvider';
import { optimizedSrc } from '@/utils/images';

const ACCOUNT = [
  { to: '/my-books', label: 'myBooks', icon: 'fas fa-book' },
  { to: '/my-courses', label: 'myCourses', icon: 'fas fa-play-circle' },
  { to: '/my-orders', label: 'myOrders', icon: 'fas fa-receipt' },
] as const;

const navClass = ({ isActive }: { isActive: boolean }) => `nav-link${isActive ? ' active' : ''}`;

/** Site header: brand, main menu, language switch and the account menu. */
export function NavBar() {
  const { t } = useTranslation('layout');
  const { user, logout } = useAuth();
  const menu = useMenu();
  const linkText = useLinkText();
  const navigate = useNavigate();
  const location = useLocation();
  const scrollY = useScrollY();
  const collapseRef = useRef<HTMLDivElement>(null);
  const isUnder = (paths: string[]) => paths.some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`));

  // Close the mobile menu after navigating.
  useEffect(() => {
    const el = collapseRef.current;
    if (el?.classList.contains('show')) Collapse.getOrCreateInstance(el, { toggle: false }).hide();
  }, [location.pathname]);

  const displayName = user ? user.name || user.email || t('account.user') : '';

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <header className={`site-header${scrollY > 8 ? ' scrolled' : ''}`}>
      <div className="container">
        {/* xl: below 1200px the logo, the menu, the switch and the account menu don't fit on one line. */}
        <nav className="navbar navbar-expand-xl p-0" aria-label={t('mainMenu')}>
          <Link to="/" className="brand me-3">
            <img src={optimizedSrc(SITE.logo)} alt="" width={92} height={46} />
            <span>
              <span className="brand-name">{SITE.name}</span>
              <span className="brand-tagline">{SITE.tagline}</span>
            </span>
          </Link>
          <LanguageSwitch />
          <button
            className="navbar-toggler"
            type="button"
            data-bs-toggle="collapse"
            data-bs-target="#navbarCollapse"
            aria-controls="navbarCollapse"
            aria-expanded="false"
            aria-label={t('toggleMenu')}
          >
            <i className="fas fa-bars"></i>
          </button>
          <div className="collapse navbar-collapse" id="navbarCollapse" ref={collapseRef}>
            <div className="navbar-nav mx-auto gap-xl-1">
              {menu.map((item) =>
                'children' in item ? (
                  <div className="nav-item dropdown" key={item.label}>
                    <a
                      href="#"
                      role="button"
                      className={`nav-link dropdown-toggle${isUnder(item.under) ? ' active' : ''}`}
                      data-bs-toggle="dropdown"
                      aria-expanded="false"
                      onClick={(e) => e.preventDefault()}
                    >
                      {t(`nav.${item.label}`)}
                    </a>
                    <div className="dropdown-menu">
                      {item.children.map((child) => (
                        <Link key={child.to} to={child.to} className={`dropdown-item${location.pathname === child.to ? ' active' : ''}`}>
                          <i className={`${child.icon} me-2 text-saffron`} style={{ width: 18 }}></i>
                          {linkText(child)}
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : (
                  <NavLink key={item.to} to={item.to} end={item.to === '/'} className={navClass}>
                    {linkText(item)}
                  </NavLink>
                ),
              )}
            </div>
            <div className="header-actions d-flex align-items-center gap-2">
              {user ? (
                <div className="dropdown">
                  <button
                    className="user-chip dropdown-toggle"
                    type="button"
                    data-bs-toggle="dropdown"
                    aria-expanded="false"
                    aria-label={t('account.menu', { name: displayName })}
                    title={displayName}
                  >
                    <Avatar name={displayName} />
                    <span className="user-chip-name text-truncate" style={{ maxWidth: 140 }}>
                      {displayName}
                    </span>
                  </button>
                  <div className="dropdown-menu dropdown-menu-end">
                    <div className="user-menu-name text-truncate" style={{ maxWidth: 240 }}>
                      {displayName}
                    </div>
                    {ACCOUNT.map((item) => (
                      <Link key={item.to} to={item.to} className="dropdown-item">
                        <i className={`${item.icon} me-2 text-saffron`} style={{ width: 18 }}></i>
                        {t(`account.${item.label}`)}
                      </Link>
                    ))}
                    <div className="dropdown-divider"></div>
                    <button type="button" className="dropdown-item" onClick={handleLogout}>
                      <i className="fas fa-sign-out-alt me-2 text-muted" style={{ width: 18 }}></i>
                      {t('account.logout')}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <Link to="/login" className="btn btn-light btn-sm">
                    {t('account.login')}
                  </Link>
                  <Link to="/register" className="btn btn-primary btn-sm">
                    {t('account.join')}
                  </Link>
                </>
              )}
            </div>
          </div>
        </nav>
      </div>
    </header>
  );
}

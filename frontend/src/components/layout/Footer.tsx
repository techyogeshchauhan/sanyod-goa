import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { settingsApi } from '@/api/catalog';
import { formsApi } from '@/api/forms';
import { ABOUT, HEALTH, SPIRITUALITY, type MenuLink } from '@/components/layout/menu';
import { useLinkText, useMenu } from '@/components/layout/useMenu';
import { VisitorLine } from '@/components/layout/VisitorCount';
import { SITE } from '@/config/site';
import { LANG } from '@/i18n/lang';
import { optimizedSrc } from '@/utils/images';

const EXPLORE: MenuLink[] = [
  { to: '/courses', label: 'courses' },
  { to: '/books', label: 'books' },
  { to: '/programs', label: 'programmes' },
  ...HEALTH,
];

const SOCIAL = [
  { key: 'facebook', icon: 'fab fa-facebook-f', label: 'Facebook' },
  { key: 'twitter', icon: 'fab fa-twitter', label: 'Twitter' },
  { key: 'instagram', icon: 'fab fa-instagram', label: 'Instagram' },
  { key: 'linkedin', icon: 'fab fa-linkedin-in', label: 'LinkedIn' },
] as const;

type SubscribeState = 'idle' | 'loading' | 'done' | 'error';

function FooterLinks({ title, links, className }: { title: string; links: MenuLink[]; className: string }) {
  const linkText = useLinkText();
  return (
    <div className={className}>
      <h4>{title}</h4>
      <ul className="footer-links">
        {links.map((l) => (
          <li key={l.to}>
            <Link to={l.to}>{linkText(l)}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Site footer: about, links, contact details, newsletter. */
export function Footer() {
  const { t } = useTranslation('layout');
  const hasDarshan = useMenu().some((m) => 'label' in m && m.label === 'darshan');
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: settingsApi.public });
  const [state, setState] = useState<SubscribeState>('idle');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const social = SOCIAL.map((item) => ({ ...item, href: settings?.socialLinks[item.key] ?? '' }))
    .filter((item) => /^https?:\/\//i.test(item.href));

  async function handleSubscribe(e: FormEvent) {
    e.preventDefault();
    // Loaded on demand: the footer is on every page, the validation library only matters here.
    const { newsletterSchema } = await import('@shared/schemas/forms');
    const parsed = newsletterSchema.safeParse({ email });
    if (!parsed.success) {
      setState('error');
      setMessage(t('footer.badEmail'));
      return;
    }
    setState('loading');
    try {
      await formsApi.newsletter(parsed.data);
      setState('done');
      setMessage(t('footer.subscribed'));
      setEmail('');
    } catch {
      setState('error');
      setMessage(t('footer.subscribeFailed'));
    }
  }

  return (
    <footer className="site-footer">
      <div aria-hidden="true" className="lotus-divider reveal"><span /></div>
      <div className="container">
        <div className="row g-5">
          <div className="col-lg-4">
            <Link to="/" className="brand mb-3">
              <img src={optimizedSrc(SITE.logo)} alt="" loading="lazy" style={{ height: 44, background: '#fff', borderRadius: 12, padding: 4 }} />
              <span>
                <span className="brand-name text-white">{SITE.name}</span>
                <span className="brand-tagline" style={{ color: '#9a93a3' }}>
                  {t('tagline')}
                </span>
              </span>
            </Link>
            <p className={`footer-about mt-3${LANG === 'hi' ? ' deva' : ''}`}>
              <Trans t={t} i18nKey="footer.about" components={{ b: <strong /> }} />
            </p>
          </div>
          <FooterLinks title={t('footer.explore')} links={hasDarshan ? [{ to: '/darshan', label: 'darshan' }, ...EXPLORE] : EXPLORE} className="col-6 col-md-3 col-lg-2" />
          <FooterLinks title={t('footer.spirituality')} links={SPIRITUALITY} className="col-6 col-md-3 col-lg-2" />
          <FooterLinks title={t('footer.sanyod')} links={ABOUT} className="col-6 col-md-3 col-lg-2" />
          <div className="col-6 col-md-3 col-lg-2">
            {(settings?.location || settings?.contactEmail || settings?.contactPhone) && <h4>{t('footer.contact')}</h4>}
            <ul className="footer-links mb-4">
              {settings?.location && <li><i className="fas fa-map-marker-alt me-2 text-saffron"></i>{settings.location}</li>}
              {settings?.contactEmail && <li><a href={`mailto:${settings.contactEmail}`}><i className="fas fa-envelope me-2 text-saffron"></i>{settings.contactEmail}</a></li>}
              {settings?.contactPhone && <li><a href={`tel:${settings.contactPhone}`}><i className="fas fa-phone me-2 text-saffron"></i>{settings.contactPhone}</a></li>}
            </ul>
            {!!settings?.workingHours.length && <>
              <h4 className="mb-2">{t('footer.hours')}</h4>
              <ul className="footer-links small" style={{ gap: '0.25rem' }}>
              {settings.workingHours.map((h) => (
                <li key={h.label}>
                  <span className="text-white-50">{h.label.replace(':', '')}</span> · {h.value}
                </li>
              ))}
              </ul>
            </>}
          </div>
        </div>

        <div className="row g-4 align-items-center mt-4">
          <div className="col-lg-6">
            <h4 className="mb-1">{t('footer.newsletterTitle')}</h4>
            <p className="mb-0 small" style={{ color: '#9a93a3' }}>
              {t('footer.newsletterText')}
            </p>
          </div>
          <div className="col-lg-6">
            <form className="newsletter" onSubmit={handleSubscribe} noValidate>
              <input
                type="email"
                aria-label={t('footer.emailLabel')}
                placeholder={t('footer.emailPlaceholder')}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (state !== 'loading') setState('idle');
                }}
              />
              <button type="submit" className="btn btn-primary btn-sm" disabled={state === 'loading'}>
                {state === 'loading' ? <i className="fas fa-spinner fa-spin"></i> : t('footer.subscribe')}
              </button>
            </form>
            {(state === 'done' || state === 'error') && (
              <div className={`small mt-2 ${state === 'done' ? 'text-success' : 'text-warning'}`} role="status">
                {message}
              </div>
            )}
          </div>
        </div>

        <div className="footer-bottom d-flex flex-column flex-md-row justify-content-between align-items-center gap-3">
          <div className="text-center text-md-start">
            <VisitorLine />
            <div>{t('footer.rights', { year: new Date().getFullYear() })}</div>
            <nav className="footer-legal" aria-label={t('footer.legal')}>
              <Link to="/terms">{t('footer.terms')}</Link>
              <Link to="/privacy">{t('footer.privacy')}</Link>
              <Link to="/refunds">{t('footer.refunds')}</Link>
            </nav>
          </div>
          <div className="d-flex align-items-center gap-3">
            {social.length > 0 && (
              <div className="social d-flex gap-2">
                {social.map((s) => (
                  <a key={s.key} href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.label}>
                    <i className={s.icon}></i>
                  </a>
                ))}
              </div>
            )}
            <Link to="/admin/login" className="footer-admin-btn">
              <i className="fas fa-user-shield" aria-hidden="true"></i> {t('footer.adminLogin')}
            </Link>
            <span>
              <Trans t={t} i18nKey="footer.credit" components={{ vedtrust: <a href="https://www.vedtrust.org/" target="_blank" rel="noopener noreferrer" /> }} />
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}

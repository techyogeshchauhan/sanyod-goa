import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Seo } from '@/components/common/Seo';
import { TempleDawn } from '@/components/ui/TempleDawn';

export default function NotFoundPage() {
  const { t } = useTranslation();
  const suggestions = [
    { to: '/courses', icon: 'fas fa-play-circle', label: t('notFound.courses') },
    { to: '/books', icon: 'fas fa-book', label: t('notFound.books') },
    { to: '/health', icon: 'fas fa-heartbeat', label: t('notFound.health') },
    { to: '/contact', icon: 'fas fa-envelope', label: t('notFound.contact') },
  ];
  return (
    <section className="page-hero scenic-hero center">
      <TempleDawn />
      <Seo title={t('notFound.title')} />
      <div className="container position-relative" style={{ zIndex: 1 }}>
        <div className="eyebrow-deva">मार्ग नहीं मिला</div>
        <div className="eyebrow">{t('notFound.eyebrow')}</div>
        <h1>{t('notFound.title')}</h1>
        <p className="lead">{t('notFound.text')}</p>
        <div className="hero-actions">
          <Link to="/" className="btn btn-primary btn-lg">
            <i className="fas fa-home"></i> {t('goHome')}
          </Link>
        </div>
        <div className="d-flex flex-wrap justify-content-center gap-2 mt-4">
          {suggestions.map((s) => (
            <Link key={s.to} to={s.to} className="btn btn-light btn-sm">
              <i className={s.icon}></i> {s.label}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

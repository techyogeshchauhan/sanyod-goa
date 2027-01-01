import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Seo } from '@/components/common/Seo';
import { PageHero, Spinner } from '@/components/ui';
import { PageError } from '@/components/common/PageState';
import { settingsApi } from '@/api/catalog';
import { ContactForm } from './ContactForm';

/** Contact (contact.php). */
export default function ContactPage() {
  const { t } = useTranslation('about');
  const { data: settings, isLoading, error } = useQuery({ queryKey: ['settings'], queryFn: settingsApi.public });
  const cards = settings ? [
    ...(settings.location ? [{ icon: 'fas fa-map-marker-alt', title: t('contact.visit'), text: settings.location, href: '' }] : []),
    ...(settings.contactEmail ? [{ icon: 'fas fa-envelope', title: t('contact.email'), text: settings.contactEmail, href: `mailto:${settings.contactEmail}` }] : []),
    ...(settings.contactPhone ? [{ icon: 'fas fa-phone-alt', title: t('contact.call'), text: settings.contactPhone, href: `tel:${settings.contactPhone}` }] : []),
  ] : [];
  return (
    <>
      <Seo title={t('contact.eyebrow')} description={t('contact.lead')} />
      <PageHero
        crumbs={[{ label: t('contact.crumb') }]}
        eyebrow={t('contact.eyebrow')}
        title={t('contact.title')}
        lead={t('contact.lead')}
      />
      <section className="section">
        <div className="container">
          {isLoading && <Spinner page />}
          {/* Together with the contact details: on a phone they are above the form and would push it down. */}
          <div className="row g-5" hidden={isLoading}>
            <div className="col-lg-5">
              <div className="d-grid gap-3">
                {error && <PageError error={error} />}
                {!isLoading && cards.length === 0 && !error && <div className="alert alert-info">{t('contact.none')}</div>}
                {cards.map((c) => (
                  <div className="card-soft reveal d-flex gap-3 align-items-center" key={c.title}>
                    <span className="icon-badge mb-0">
                      <i className={c.icon}></i>
                    </span>
                    <div>
                      <div className="small text-muted">{c.title}</div>
                      {c.href ? (
                        <a href={c.href} className="fw-600 text-ink">
                          {c.text}
                        </a>
                      ) : (
                        <div className="fw-600 text-ink">{c.text}</div>
                      )}
                    </div>
                  </div>
                ))}
                {!!settings?.workingHours.length && <div className="card-soft reveal">
                  <div className="d-flex gap-3 align-items-center mb-3">
                    <span className="icon-badge indigo mb-0">
                      <i className="fas fa-clock"></i>
                    </span>
                    <h3 className="h5 mb-0">{t('contact.hours')}</h3>
                  </div>
                  <ul className="list-unstyled mb-0 small">
                    {settings.workingHours.map((h) => (
                      <li key={h.label} className="d-flex justify-content-between py-1 border-bottom" style={{ borderColor: 'var(--line)' }}>
                        <span className="text-muted">{h.label.replace(':', '')}</span>
                        <span className="text-ink fw-600 text-end">{h.value}</span>
                      </li>
                    ))}
                  </ul>
                </div>}
              </div>
            </div>
            <div className="col-lg-7">
              <div className="card-flat reveal">
                <h2 className="h3 mb-1">{t('contact.send')}</h2>
                <p className="text-muted mb-4">{t('contact.required')}</p>
                <ContactForm />
              </div>
            </div>
          </div>
          {settings?.location && <div className="mt-4 reveal">
            <div className="rounded-xl overflow-hidden shadow-soft" style={{ height: 380 }}>
              <iframe
                title={t('contact.map')}
                src={`https://www.google.com/maps?q=${encodeURIComponent(settings.location)}&output=embed`}
                style={{ border: 0, width: '100%', height: '100%' }}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              ></iframe>
            </div>
          </div>}
        </div>
      </section>
    </>
  );
}

import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Seo } from '@/components/common/Seo';
import { Avatar, CtaBand, FeatureCard, PageHero, QuoteCard, Section, type Tone } from '@/components/ui';
import { withTexts } from '@/i18n/withTexts';
import { GuidanceConsultationModal, type BookingRequest } from './GuidanceConsultationModal';

const PATH: { icon: string; tone: Tone }[] = [
  { icon: 'fas fa-search', tone: 'indigo' },
  { icon: 'fas fa-user-tie', tone: 'saffron' },
  { icon: 'fas fa-road', tone: 'sage' },
  { icon: 'fas fa-chart-line', tone: 'gold' },
];

const MENTORS: { key: NonNullable<BookingRequest['mentor']> }[] = [{ key: 'swami' }, { key: 'priya' }, { key: 'rajan' }];

const PLANS: { plan: NonNullable<BookingRequest['plan']>; icon: string; price: string; featured?: boolean }[] = [
  { plan: 'one-on-one', icon: 'fas fa-video', price: '₹999', featured: true },
  { plan: 'monthly', icon: 'fas fa-calendar-alt', price: '₹3,499' },
  { plan: 'group', icon: 'fas fa-users', price: '₹499' },
];

/** Personal Guidance (presonal.php): every booking button opens the free consultation form. */
export default function PersonalGuidancePage() {
  const { t } = useTranslation('spirituality');
  const [booking, setBooking] = useState<BookingRequest | null>(null);
  const book = useCallback((request: BookingRequest) => () => setBooking(request), []);
  const close = useCallback(() => setBooking(null), []);

  return (
    <>
      <Seo title={t('guidance.title')} description={t('guidance.lead')} />
      <PageHero
        center
        crumbs={[{ label: t('crumb') }, { label: t('guidance.title') }]}
        deva="गुरुकृपा हि केवलम्"
        title={t('guidance.title')}
        lead={t('guidance.lead')}
        actions={
          <>
            <a href="#mentors" className="btn btn-light btn-lg">
              <i className="fas fa-user-tie text-saffron"></i> {t('guidance.meet')}
            </a>
            <button type="button" className="btn btn-primary btn-lg" onClick={book({})}>
              <i className="fas fa-calendar-check"></i> {t('guidance.book')}
            </button>
          </>
        }
      >
        <p className="text-muted small mt-4 mb-0">
          <i className="fas fa-quote-left me-2 text-saffron"></i>
          {t('guidance.quote')}
        </p>
      </PageHero>

      <Section deva="मार्गदर्शन मार्ग" title={t('guidance.path.title')} lead={t('guidance.path.lead')}>
        <div className="row g-3 g-md-4 grid-compact">
          {withTexts(PATH, t('guidance.path.items', { returnObjects: true })).map((p) => (
            <div className="col-6 col-lg-3" key={p.title}>
              <FeatureCard icon={p.icon} title={p.title} text={p.text} tone={p.tone} />
            </div>
          ))}
        </div>
      </Section>

      <Section id="mentors" tone="alt" deva="गुरुवर्याः" title={t('guidance.mentors.title')} lead={t('guidance.mentors.lead')}>
        <div className="row g-4">
          {withTexts(MENTORS, t('guidance.mentors.items', { returnObjects: true })).map((m) => (
            <div className="col-md-6 col-lg-4" key={m.key}>
              <div className="card-soft hover reveal d-flex flex-column">
                <div className="d-flex gap-3 align-items-center mb-3">
                  <Avatar name={m.name} size="lg" />
                  <div>
                    <h3 className="h4 mb-1">{m.name}</h3>
                    <div className="small text-muted">{m.tagline}</div>
                  </div>
                </div>
                <span className="chip indigo align-self-start mb-3">{m.badge}</span>
                <p className="text-muted">{m.text}</p>
                <button type="button" className="btn btn-primary btn-sm align-self-start mt-auto" onClick={book({ mentor: m.key })}>
                  {t('guidance.mentors.book')}
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="text-center mt-4">
          <button type="button" className="btn btn-light" onClick={book({ mentor: 'any' })}>
            <i className="fas fa-users text-saffron"></i> {t('guidance.mentors.any')}
          </button>
        </div>
      </Section>

      <Section id="process" deva="प्रक्रिया" title={t('guidance.process.title')} lead={t('guidance.process.lead')}>
        <div className="container-narrow steps">
          {t('guidance.process.items', { returnObjects: true }).map((s, i) => (
            <div className="card-soft reveal step" key={s.title}>
              <span className="step-num">{String(i + 1).padStart(2, '0')}</span>
              <div>
                <h3 className="h4">{s.title}</h3>
                <p className="text-muted mb-0">{s.text}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section tone="alt" deva="व्यक्तिगत सत्र" title={t('guidance.plans.title')} lead={t('guidance.plans.lead')}>
        <div className="row g-4 align-items-stretch">
          {withTexts(PLANS, t('guidance.plans.items', { returnObjects: true })).map((p) => (
            <div className="col-md-4" key={p.plan}>
              <div className={`card-soft hover reveal d-flex flex-column ${p.featured ? 'plan-featured' : ''}`}>
                <div className="d-flex justify-content-between align-items-start mb-3">
                  <span className="icon-badge mb-0">
                    <i className={p.icon}></i>
                  </span>
                  <span className={`chip ${p.featured ? 'solid' : 'muted'}`}>{p.badge}</span>
                </div>
                <h3 className="h4">{p.title}</h3>
                <p className="text-muted">{p.text}</p>
                <div className="my-3">
                  <span className="price">{p.price}</span>
                  <span className="text-muted ms-1">{p.per}</span>
                  {p.note && <div className="small text-sage fw-600 mt-1">{p.note}</div>}
                </div>
                <button type="button" className={`btn ${p.featured ? 'btn-primary' : 'btn-outline-primary'} w-100 mt-auto`} onClick={book({ plan: p.plan })}>
                  {p.cta}
                </button>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section deva="शिष्य अनुभव" title={t('guidance.testimonials.title')} lead={t('guidance.testimonials.lead')}>
        <div className="row g-4">
          {t('guidance.testimonials.items', { returnObjects: true }).map((said) => (
            <div className="col-md-6" key={said.name}>
              <QuoteCard quote={`“${said.q}”`}>
                <div className="d-flex align-items-center gap-3 mt-3">
                  <Avatar name={said.name} />
                  <div>
                    <div className="fw-600 text-ink">{said.name}</div>
                    <div className="small text-muted">{said.note}</div>
                  </div>
                </div>
              </QuoteCard>
            </div>
          ))}
        </div>
      </Section>

      <Section tone="alt" deva="प्रश्नोत्तर" title={t('guidance.faq.title')} lead={t('guidance.faq.lead')}>
        <div className="container-narrow faq reveal">
          {t('guidance.faq.items', { returnObjects: true }).map((f, i) => (
            <details key={f.q} open={i === 0}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
        <div className="text-center mt-4">
          <button type="button" className="btn btn-ink" onClick={book({})}>
            <i className="fas fa-comment-alt"></i> {t('guidance.faq.ask')}
          </button>
        </div>
      </Section>

      <section className="section">
        <div className="container">
          <CtaBand
            deva="गुरुर्ब्रह्मा गुरुर्विष्णुः गुरुर्देवो महेश्वरः"
            title={t('guidance.cta.title')}
            lead={t('guidance.cta.lead')}
            actions={
              <button type="button" className="btn btn-primary btn-lg" onClick={book({})}>
                <i className="fas fa-calendar-plus"></i> {t('guidance.cta.book')}
              </button>
            }
          />
        </div>
      </section>

      {booking && <GuidanceConsultationModal request={booking} onClose={close} />}
    </>
  );
}

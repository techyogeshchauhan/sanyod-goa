import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Seo } from '@/components/common/Seo';
import { Avatar, CtaBand, FeatureCard, FitImage, PageHero, QuoteCard, Section, type Tone } from '@/components/ui';
import { withTexts } from '@/i18n/withTexts';

const STOCK = 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80';

const WHY: { icon: string; tone: Tone }[] = [
  { icon: 'fas fa-hands', tone: 'saffron' },
  { icon: 'fas fa-book-reader', tone: 'indigo' },
  { icon: 'fas fa-heart', tone: 'rose' },
  { icon: 'fas fa-globe-asia', tone: 'sage' },
];

const SCHEDULE = [
  { tone: 'rose' },
  { tone: 'gold' },
  { tone: 'indigo' },
];

const MUSIC: { icon: string; tone: Tone }[] = [
  { icon: 'fas fa-music', tone: 'saffron' },
  { icon: 'fas fa-om', tone: 'indigo' },
  { icon: 'fas fa-drum', tone: 'sage' },
];

const TESTIMONIALS = [
  { stars: 5 },
  { stars: 4.5 },
  { stars: 5 },
  { stars: 5 },
];

function Stars({ n }: { n: number }) {
  const { t } = useTranslation('spirituality');
  return (
    <div className="text-warning small" aria-label={t('community.testimonials.stars', { stars: n })} role="img">
      {Array.from({ length: 5 }, (_, i) => (
        <i key={i} className={i + 1 <= n ? 'fas fa-star' : i < n ? 'fas fa-star-half-alt' : 'far fa-star'}></i>
      ))}
    </div>
  );
}

/** Community & Satsang (counity.php). */
export default function CommunityPage() {
  const { t } = useTranslation('spirituality');
  return (
    <>
      <Seo title={t('community.title')} description={t('community.lead')} />
      <PageHero
        center
        crumbs={[{ label: t('crumb') }, { label: t('community.title') }]}
        deva="सत्संग कीर्तन"
        title={t('community.title')}
        lead={t('community.lead')}
        actions={
          <>
            <a href="#join" className="btn btn-primary btn-lg">
              <i className="fas fa-users"></i> {t('community.join')}
            </a>
            <a href="#schedule" className="btn btn-light btn-lg">
              <i className="fas fa-calendar-alt text-saffron"></i> {t('community.viewSchedule')}
            </a>
          </>
        }
      />

      <Section deva="सामुदायिक लाभ" title={t('community.why.title')} lead={t('community.why.lead')}>
        <div className="row g-3 g-md-4 grid-compact">
          {withTexts(WHY, t('community.why.items', { returnObjects: true })).map((w) => (
            <div className="col-6 col-lg-3" key={w.title}>
              <FeatureCard icon={w.icon} title={w.title} text={w.text} tone={w.tone} />
            </div>
          ))}
        </div>
      </Section>

      <Section id="schedule" tone="alt" deva="सत्संग कार्यक्रम" title={t('community.schedule.title')} lead={t('community.schedule.lead')}>
        <div className="container-narrow d-grid gap-3">
          {withTexts(SCHEDULE, t('community.schedule.items', { returnObjects: true })).map((s) => (
            <div className="card-soft reveal" key={s.title}>
              <div className="d-flex gap-2 align-items-center flex-wrap mb-2">
                <span className="small fw-600 text-saffron">
                  <i className="far fa-clock me-1"></i>
                  {s.time}
                </span>
                <span className={`chip ${s.tone}`}>{s.badge}</span>
              </div>
              <h3 className="h4">{s.title}</h3>
              <p className="text-muted">{s.text}</p>
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                <span className="small text-muted">
                  <i className="fas fa-user-circle me-1"></i>
                  {s.host}
                </span>
                <Link to="/programs" className="btn btn-primary btn-sm">
                  {s.cta}
                </Link>
              </div>
            </div>
          ))}
        </div>
        <div className="text-center mt-4">
          <Link to="/programs" className="btn btn-ink">
            <i className="fas fa-calendar"></i> {t('community.schedule.all')}
          </Link>
        </div>
      </Section>

      <Section deva="साधक समुदाय" title={t('community.members.title')} lead={t('community.members.lead')}>
        <div className="row g-4">
          {t('community.members.items', { returnObjects: true }).map((m) => (
            <div className="col-md-4" key={m.name}>
              <div className="card-soft hover reveal text-center">
                <Avatar name={m.name} size="lg" />
                <span className="chip d-inline-flex mt-3">{m.role}</span>
                <h3 className="h4 mt-2 mb-1">{m.name}</h3>
                <p className="text-muted small mb-0">{m.text}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section tone="alt" deva="भजन कीर्तन" title={t('community.music.title')} lead={t('community.music.lead')}>
        <div className="row g-3 g-md-4 list-compact">
          {withTexts(MUSIC, t('community.music.items', { returnObjects: true })).map((m) => (
            <div className="col-md-4" key={m.title}>
              <FeatureCard icon={m.icon} title={m.title} text={m.text} tone={m.tone}>
                <Link to="/programs" className="btn btn-light btn-sm mt-3">
                  {m.cta}
                </Link>
              </FeatureCard>
            </div>
          ))}
        </div>
      </Section>

      <Section deva="ज्ञान चर्चा" title={t('community.forums.title')} lead={t('community.forums.lead')}>
        <div className="container-narrow d-grid gap-3">
          {t('community.forums.items', { returnObjects: true }).map((f) => (
            <div className="card-soft reveal" key={f.title}>
              <h3 className="h4">{f.title}</h3>
              <p className="text-muted mb-0">{f.text}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section tone="alt" deva="आभासी सत्संग" title={t('community.virtual.title')} lead={t('community.virtual.lead')}>
        <div className="row g-4">
          {t('community.virtual.items', { returnObjects: true }).map((v) => (
            <div className="col-md-6" key={v.title}>
              <article className="card-soft card-media hover reveal">
                <div className="media">
                  <span className="media-tag chip solid">{v.tag}</span>
                  <FitImage src={STOCK} loading="lazy" />
                </div>
                <div className="body">
                  <h3 className="h4">{v.title}</h3>
                  <p className="text-muted">{v.text}</p>
                  <Link to="/courses" className="btn btn-primary btn-sm mt-auto align-self-start">
                    {v.cta}
                  </Link>
                </div>
              </article>
            </div>
          ))}
        </div>
      </Section>

      <Section deva="अनुभव कथन" title={t('community.testimonials.title')} lead={t('community.testimonials.lead')}>
        <div className="row g-4">
          {withTexts(TESTIMONIALS, t('community.testimonials.items', { returnObjects: true })).map((said) => (
            <div className="col-md-6" key={said.c}>
              <QuoteCard quote={`“${said.q}”`} cite={`— ${said.c}`}>
                <div className="mt-2">
                  <Stars n={said.stars} />
                </div>
              </QuoteCard>
            </div>
          ))}
        </div>
      </Section>

      <section className="section pt-0" id="join">
        <div className="container">
          <CtaBand
            deva="साधक भवन्तु सुखिनः"
            title={t('community.cta.title')}
            lead={t('community.cta.lead')}
            actions={
              <>
                <Link to="/register" className="btn btn-primary btn-lg">
                  <i className="fas fa-user-plus"></i> {t('community.cta.register')}
                </Link>
                <Link to="/contact" className="btn btn-outline-light btn-lg">
                  <i className="fas fa-comment-alt"></i> {t('community.cta.talk')}
                </Link>
              </>
            }
          />
        </div>
      </section>
    </>
  );
}

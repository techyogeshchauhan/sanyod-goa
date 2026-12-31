import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Seo } from '@/components/common/Seo';
import { CtaBand, FeatureCard, PageHero, Section, type Tone } from '@/components/ui';
import { withTexts } from '@/i18n/withTexts';

const PILLARS: { icon: string; tone: Tone }[] = [
  { icon: 'fas fa-handshake', tone: 'saffron' },
  { icon: 'fas fa-users', tone: 'sage' },
  { icon: 'fas fa-graduation-cap', tone: 'indigo' },
];

const INITIATIVES: { icon: string; tone: Tone }[] = [
  { icon: 'fas fa-globe-americas', tone: 'sky' },
  { icon: 'fas fa-balance-scale', tone: 'gold' },
  { icon: 'fas fa-microphone', tone: 'rose' },
];

const PARTNERS = ['fas fa-university', 'fas fa-hands-helping', 'fas fa-globe', 'fas fa-shield-alt', 'fas fa-hand-holding-heart', 'fas fa-peace'];

/** Peace Building and Global Collaboration (Peace_Building.php). */
export default function PeaceBuildingPage() {
  const { t } = useTranslation('about');
  return (
    <>
      <Seo title={t('peace.crumb')} description={t('peace.lead')} />
      <PageHero
        center
        crumbs={[{ label: t('peace.crumb') }]}
        eyebrow={t('peace.crumb')}
        title={t('peace.title')}
        lead={t('peace.lead')}
        actions={
          <a href="#action" className="btn btn-primary btn-lg">
            <i className="fas fa-dove"></i> {t('peace.join')}
          </a>
        }
      />
      <Section id="pillars" eyebrow={t('peace.pillars.eyebrow')} title={t('peace.pillars.title')} lead={t('peace.pillars.lead')}>
        <div className="row g-3 g-md-4 list-compact">
          {withTexts(PILLARS, t('peace.pillars.items', { returnObjects: true })).map((p) => (
            <div className="col-md-4" key={p.title}>
              <FeatureCard icon={p.icon} title={p.title} text={p.text} tone={p.tone} />
            </div>
          ))}
        </div>
      </Section>
      <Section id="initiatives" tone="alt" eyebrow={t('peace.initiatives.eyebrow')} title={t('peace.initiatives.title')} lead={t('peace.initiatives.lead')}>
        <div className="row g-3 g-md-4 list-compact">
          {withTexts(INITIATIVES, t('peace.initiatives.items', { returnObjects: true })).map((p) => (
            <div className="col-md-4" key={p.title}>
              <FeatureCard icon={p.icon} title={p.title} text={p.text} tone={p.tone} />
            </div>
          ))}
        </div>
      </Section>
      <Section id="partners" eyebrow={t('peace.partners.eyebrow')} title={t('peace.partners.title')} lead={t('peace.partners.lead')}>
        <div className="row g-3 justify-content-center">
          {PARTNERS.map((icon) => (
            <div className="col-4 col-md-2" key={icon}>
              <div className="card-soft reveal d-flex align-items-center justify-content-center" style={{ aspectRatio: '1' }}>
                <i className={`${icon} fa-2x text-muted`}></i>
              </div>
            </div>
          ))}
        </div>
      </Section>
      <section className="section pt-0" id="action">
        <div className="container">
          <CtaBand
            title={t('peace.cta.title')}
            lead={t('peace.cta.lead')}
            actions={
              <>
                <Link to="/contact" className="btn btn-primary btn-lg">
                  {t('peace.cta.volunteer')}
                </Link>
                <Link to="/contact" className="btn btn-outline-light btn-lg">
                  {t('peace.cta.chapter')}
                </Link>
                <Link to="/contact" className="btn btn-outline-light btn-lg">
                  {t('peace.cta.donate')}
                </Link>
              </>
            }
          />
        </div>
      </section>
    </>
  );
}

import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { RichText } from '@/components/common/RichText';
import { Seo } from '@/components/common/Seo';
import { CtaBand, FitImage, PageHero } from '@/components/ui';
import { withTexts } from '@/i18n/withTexts';

const BLOCKS = [
  { image: '/images/SanYod.jpg', icon: 'fas fa-om' },
  { image: '/images/IMG-20250921-WA0003.jpg', icon: 'fas fa-yin-yang' },
  { image: '/images/IMG-20250921-WA0004.jpg', icon: 'fas fa-mountain' },
  { image: '/images/IMG-20250921-WA0002.jpg', icon: 'fas fa-seedling' },
  { image: '/img/WhatsApp-Image-2025-11-01-at-20.33.28_d2d0929a.jpg', icon: 'fas fa-spa' },
  { image: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80', icon: 'fas fa-infinity' },
];

/** About (about.php). */
export default function AboutPage() {
  const { t } = useTranslation('about');
  return (
    <>
      <Seo title={t('about.eyebrow')} description={t('about.lead')} />
      <PageHero
        crumbs={[{ label: t('about.crumb') }]}
        deva="सांख्य योग दर्शन"
        eyebrow={t('about.eyebrow')}
        title={t('about.title')}
        lead={t('about.lead')}
      />
      {withTexts(BLOCKS, t('about.blocks', { returnObjects: true })).map((b, i) => (
        <section key={b.title} className={`section${i % 2 ? ' section-alt' : ''}`}>
          <div className="container">
            <div className="row align-items-center g-5">
              <div className={`col-lg-6 ${i % 2 ? 'order-lg-2' : ''}`}>
                <div className="split-media reveal">
                  <FitImage src={b.image} loading="lazy" />
                </div>
              </div>
              <div className="col-lg-6">
                <div className="reveal">
                  <span className="icon-badge">
                    <i className={b.icon}></i>
                  </span>
                  <h2 className="deva mb-3">{b.title}</h2>
                  <div className="prose deva-text">
                    <RichText text={b.text} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      ))}
      <section className="section pt-0 section-alt">
        <div className="container">
          <CtaBand
            deva={t('about.cta.deva')}
            title={t('about.cta.title')}
            lead={t('about.cta.lead')}
            actions={
              <>
                <Link to="/courses" className="btn btn-primary btn-lg">
                  {t('about.cta.courses')}
                </Link>
                <Link to="/contact" className="btn btn-outline-light btn-lg">
                  {t('about.cta.contact')}
                </Link>
              </>
            }
          />
        </div>
      </section>
    </>
  );
}

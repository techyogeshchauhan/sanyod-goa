// Home page (index.php content, redesigned). Texts are the live page's; layout is the SANYOD design system.
import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { HomeCourses } from '@shared/types/course';
import { YouTubeFacade } from '@/components/common/YouTubeFacade';
import { CourseCard } from '@/components/courses/CourseCard';
import { VisitorBand } from '@/components/layout/VisitorCount';
import { FeatureCard, Section, type Tone } from '@/components/ui';
import { useTopics } from '@/hooks/useTopics';
import { withTexts } from '@/i18n/withTexts';
import { optimizedSrc } from '@/utils/images';

const WHY: { icon: string; tone: Tone }[] = [
  { icon: 'fas fa-video', tone: 'saffron' },
  { icon: 'fas fa-rupee-sign', tone: 'gold' },
  { icon: 'fas fa-book', tone: 'sage' },
  { icon: 'fab fa-whatsapp', tone: 'sky' },
  { icon: 'fas fa-clock', tone: 'rose' },
  { icon: 'fas fa-file-alt', tone: 'indigo' },
  { icon: 'fas fa-certificate', tone: 'saffron' },
  { icon: 'fas fa-comments', tone: 'sage' },
];

const QUICK: { to: string; icon: string; tone: Tone }[] = [
  { to: '/programs', icon: 'fas fa-chalkboard-teacher', tone: 'indigo' },
  { to: '/personality-test', icon: 'fas fa-brain', tone: 'rose' },
  { to: '/books', icon: 'fas fa-book', tone: 'gold' },
  { to: '/courses', icon: 'fas fa-graduation-cap', tone: 'saffron' },
  { to: '/spirituality/indian-knowledge', icon: 'fas fa-spa', tone: 'sage' },
  { to: '/health', icon: 'fas fa-heart', tone: 'rose' },
  { to: '/contact', icon: 'fas fa-phone-alt', tone: 'sky' },
];

const MASTERCLASSES = [{ icon: 'fas fa-language' }, { icon: 'fas fa-book-open' }, { icon: 'fas fa-spa' }];

/** One word at a time, cross-fading (replaces the live typing effect). */
function RotatingWord({ words, interval = 2200 }: { words: string[]; interval?: number }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setI((n) => (n + 1) % words.length), interval);
    return () => window.clearInterval(id);
  }, [words.length, interval]);
  return (
    <span className="accent" key={i} style={{ display: 'inline-block', animation: 'rw-in .5s ease' }}>
      {words[i]}
    </span>
  );
}

export default function HomeContent({ courses, loggedIn }: { courses?: HomeCourses; loggedIn: boolean }) {
  const { t } = useTranslation('home');
  const { data: darshan } = useTopics('darshan');
  // Certificates are set per course in the admin panel; without any, the site doesn't promise one.
  const certificates = [...(courses?.newArrivals ?? []), ...(courses?.popular ?? [])].some((c) => c.hasCertificate);
  const why = withTexts(WHY, t('why.items', { returnObjects: true })).filter((f) => certificates || f.icon !== 'fas fa-certificate');
  // As in the menu, Darshan appears once its first topic is published.
  const quick = [
    ...(darshan?.length ? [{ to: '/darshan', icon: 'fas fa-om', tone: 'saffron' as const, ...t('quick.darshan', { returnObjects: true }) }] : []),
    ...withTexts(QUICK, t('quick.items', { returnObjects: true })),
  ];
  return (
    <>
      {/* Hero */}
      <section className="home-hero">
        <div className="container">
          <div className="row align-items-center g-5">
            <div className="col-md-7">
              <div className="eyebrow-deva">सांख्य · योग · दर्शन</div>
              <h1 className="display-title">
                <Trans t={t} i18nKey="hero.title" components={{ a: <span className="accent" /> }} />
              </h1>
              <p className="lead mt-3">
                {t('hero.lead')}
              </p>
              <div className="hero-actions">
                <Link to="/courses" className="btn btn-primary btn-lg">
                  <i className="fas fa-search"></i> {t('hero.find')}
                </Link>
                <a href="#introduction" className="btn btn-light btn-lg">
                  <i className="fas fa-play-circle text-saffron"></i> {t('hero.watch')}
                </a>
              </div>
              <p className="text-muted small mt-4 mb-0">
                <i className="fas fa-users me-2 text-saffron"></i>
                <Trans t={t} i18nKey="hero.for" components={{ w: <RotatingWord words={t('hero.seekers', { returnObjects: true })} /> }} />
              </p>
            </div>
            <div className="col-md-5">
              <div className="hero-visual">
                <img src={optimizedSrc('/images/SanYod.jpg')} alt={t('hero.imageAlt')} width={853} height={1280} {...{ fetchpriority: 'high' }} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Introduction video */}
      <Section id="introduction" eyebrow={t('intro.eyebrow')} title={t('intro.title')} lead={t('intro.lead')}>
        <div className="row justify-content-center">
          <div className="col-lg-10 reveal">
            <div className="ratio ratio-16x9 rounded-xl overflow-hidden shadow-soft">
              <YouTubeFacade id="ey3lX6OpVps" title={t('intro.video')} />
            </div>
            <div className="text-center mt-4">
              <Link to="/courses" className="btn btn-ink">
                <i className="fas fa-gem"></i> {t('intro.start')}
              </Link>
            </div>
          </div>
        </div>
      </Section>

      {/* Why SANYOD */}
      <Section tone="alt" eyebrow={t('why.eyebrow')} title={t('why.title')} lead={t('why.lead')}>
        <div className="row g-3 g-sm-4 grid-compact justify-content-center">
          {why.map((f) => (
            <div className="col-6 col-lg-3" key={f.title}>
              <FeatureCard icon={f.icon} title={f.title} text={f.text} tone={f.tone} />
            </div>
          ))}
        </div>
      </Section>

      {/* Courses from the API */}
      <Section eyebrow={t('courses.eyebrow')} title={t('courses.title')} lead={t('courses.lead')}>
        {courses && courses.newArrivals.length > 0 && (
          <>
            <h3 className="h4 mb-4 reveal">
              <i className="fas fa-seedling text-sage me-2"></i>{t('courses.new')}
            </h3>
            <div className="row g-4 mb-4">
              {courses.newArrivals.map((c) => (
                <div className="col-md-6 col-lg-4" key={c.id}>
                  <CourseCard course={c} tag={<span className="chip solid">{t('courses.newTag')}</span>}>
                    <Link to={`/courses/${c.slug}`} className="btn btn-primary btn-sm">
                      {c.videoCount > 0 ? t('courses.enroll') : t('courses.details')}
                    </Link>
                  </CourseCard>
                </div>
              ))}
            </div>
          </>
        )}
        {courses && courses.popular.length > 0 && (
          <>
            <h3 className="h4 mb-4 reveal">
              <i className="fas fa-fire text-saffron me-2"></i>{t('courses.popular')}
            </h3>
            <div className="row g-4">
              {courses.popular.map((c) => (
                <div className="col-md-6 col-lg-4" key={c.id}>
                  <CourseCard course={c} tag={<span className="chip">{t('courses.popularTag')}</span>}>
                    <Link to={`/courses/${c.slug}`} className="btn btn-primary btn-sm">
                      {c.videoCount > 0 ? t('courses.enroll') : t('courses.details')}
                    </Link>
                  </CourseCard>
                </div>
              ))}
            </div>
          </>
        )}
        <div className="text-center mt-4">
          <Link to={loggedIn ? '/courses' : '/login'} className="btn btn-outline-primary">
            {loggedIn ? t('courses.all') : t('courses.allLogin')} <i className="fas fa-arrow-right"></i>
          </Link>
        </div>
      </Section>

      {/* Quick access */}
      <Section tone="alt" eyebrow={t('quick.eyebrow')} title={t('quick.title')} lead={t('quick.lead')}>
        <div className="row g-3 g-sm-4 justify-content-center grid-compact">
          {quick.map((q) => (
            <div className="col-6 col-lg-3" key={q.to}>
              <Link to={q.to} className="card-soft hover reveal text-decoration-none">
                <span className={`icon-badge ${q.tone === 'saffron' ? '' : q.tone}`}>
                  <i className={q.icon}></i>
                </span>
                <h3 className="h4">{q.title}</h3>
                <p className="text-muted small">{q.text}</p>
                <span className="fw-600 text-saffron small">
                  {q.cta} <i className="fas fa-arrow-right ms-1"></i>
                </span>
              </Link>
            </div>
          ))}
        </div>
      </Section>

      {/* Why study */}
      <Section eyebrow={t('study.eyebrow')} title={t('study.title')}>
        <div className="row g-4">
          {t('study.items', { returnObjects: true }).map((s, i) => (
            <div className="col-md-6" key={s.title}>
              <div className="card-soft reveal d-flex gap-3">
                <span className="step-num">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <h3 className="h4">{s.title}</h3>
                  <p className="text-muted mb-0">{s.text}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* Free masterclasses */}
      <Section tone="alt" eyebrow={t('free.eyebrow')} title={t('free.title')}>
        <div className="row g-4 justify-content-center">
          {withTexts(MASTERCLASSES, t('free.items', { returnObjects: true })).map((m) => (
            <div className="col-md-4" key={m.title}>
              <div className="card-soft hover reveal text-center">
                <span className="chip sage mb-3">{t('free.tag')}</span>
                <div>
                  <span className="icon-badge lg">
                    <i className={m.icon}></i>
                  </span>
                </div>
                <h3 className="h4 deva">{m.title}</h3>
                <p className="text-muted">{m.text}</p>
                <Link to="/courses" className="btn btn-outline-primary btn-sm">
                  {t('free.join')}
                </Link>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <VisitorBand />

      {/* Video + closing line */}
      <Section>
        <div className="row justify-content-center">
          <div className="col-lg-10 reveal">
            <div className="ratio ratio-16x9 rounded-xl overflow-hidden shadow-soft bg-dark">
              <video controls preload="metadata">
                <source src="/images/videos/video.mp4" type="video/mp4" />
              </video>
            </div>
            <p className="text-center h3 mt-4 mb-0">
              <Trans t={t} i18nKey="closing" components={{ w: <RotatingWord words={t('countries', { returnObjects: true })} interval={2000} /> }} />
            </p>
          </div>
        </div>
      </Section>
    </>
  );
}

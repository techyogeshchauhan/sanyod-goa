import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { HomeCourses } from '@shared/types/course';
import { YouTubeFacade } from '@/components/common/YouTubeFacade';
import { CourseCard } from '@/components/courses/CourseCard';
import { VisitorBand } from '@/components/layout/VisitorCount';
import { useTopics } from '@/hooks/useTopics';
import { optimizedSrc } from '@/utils/images';
import HomeGallery from './HomeGallery';

const SUBJECTS = [
  { key: 'courses', icon: 'graduation-cap' },
  { key: 'darshan', icon: 'om' },
  { key: 'books', icon: 'book-open' },
  { key: 'health', icon: 'leaf' },
] as const;

function Sunrise() {
  const { t } = useTranslation('home');
  return (
    <div className="sunrise">
      <div className="sunrise-disc" aria-hidden="true" />
      <svg className="sunrise-lotus" viewBox="-250 -250 500 500" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth=".85">
        <defs>
          <g id="home-petal">
            <path d="M0 -120 Q-54 -169 0 -245 Q54 -169 0 -120Z M0 -142 Q-31 -181 0 -224 Q31 -181 0 -142Z" />
            <path d="M0 -147V-205" />
            <circle cy="-212" r="2" fill="currentColor" />
          </g>
        </defs>
        <circle r="231" strokeDasharray="1 5" strokeWidth="2" />
        <circle r="192" />
        <circle r="188" />
        {Array.from({ length: 24 }, (_, i) => (
          <use key={i} href="#home-petal" transform={`rotate(${i * 15})`} />
        ))}
      </svg>
      <img src={optimizedSrc('/images/SanYod.jpg')} alt={t('hero.imageAlt')} width={853} height={1280} {...{ fetchpriority: 'high' }} />
    </div>
  );
}

export default function HomeContent({ courses, loggedIn }: { courses?: HomeCourses; loggedIn: boolean }) {
  const { t } = useTranslation('home');
  const { t: courseText } = useTranslation('courses');
  const { t: layout } = useTranslation('layout');
  const { data: darshan } = useTopics('darshan');
  const subjects = SUBJECTS.filter(({ key }) => key !== 'darshan' || darshan?.some((topic) => !topic.parentSlug));
  const list = courses ? [...courses.newArrivals, ...courses.popular] : [];
  const featured = list.filter((item, index) => list.findIndex((other) => other.id === item.id) === index).slice(0, 3);

  return (
    <>
      <section className="home-hero">
        <div className="container home-opening">
          <div className="home-copy">
            <div className="home-kicker" lang="hi">सांख्य · योग · दर्शन</div>
            <h1><Trans t={t} i18nKey="hero.title" components={{ accent: <span /> }} /></h1>
            <p>{t('hero.lead')}</p>
            <div className="home-actions">
              <Link to="/courses" className="btn home-button">
                {t('hero.find')} <i className="fas fa-arrow-right" aria-hidden="true" />
              </Link>
              <a
                href="#introduction"
                className="watch-link"
                onClick={() => document.getElementById('introduction')?.focus({ preventScroll: true })}
              >
                <i className="fas fa-play" aria-hidden="true" /> {t('hero.watch')}
              </a>
            </div>
            {loggedIn && <Link className="home-link mt-3" to="/my-courses">{courseText('mine')} →</Link>}
          </div>
          <Sunrise />
        </div>
      </section>

      <HomeGallery />

      <section className="container home-subjects" aria-labelledby="choose-subject">
        <h2 id="choose-subject">{t('subjects.title')}</h2>
        <div className="subject-links">
          {subjects.map(({ key, icon }) => (
            <Link key={key} to={`/${key}`}>
              <span><i className={`fas fa-${icon}`} aria-hidden="true" />{layout(`nav.${key}`)}</span>
              <small>{t(`subjects.${key}`)}</small>
            </Link>
          ))}
        </div>
      </section>

      <section className="section section-alt" aria-labelledby="featured-courses">
        <div className="container">
          <div className="home-heading">
            <h2 id="featured-courses">{t('courses.title')}</h2>
            <Link className="home-link" to="/courses">{t('courses.all')} →</Link>
          </div>
          {featured.length > 0 && (
            <div className="row g-4">
              {featured.map((course) => (
                <div className="col-md-6 col-lg-4" key={course.id}>
                  <CourseCard
                    course={course}
                    tag={<span className="chip solid">{course.videoCount ? courseText(`typeOne.${course.type}`) : courseText('soon')}</span>}
                  >
                    <Link to={`/courses/${course.slug}`} className="home-link">{courseText('details')} →</Link>
                    {course.hasCertificate && <span className="chip sage">{courseText('certificate')}</span>}
                  </CourseCard>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="container section" id="introduction" tabIndex={-1} aria-labelledby="intro-title">
        <div className="row align-items-center gy-4 justify-content-between">
          <div className="col-lg-5">
            <h2 id="intro-title">{t('intro.title')}</h2>
            <p>{t('intro.lead')}</p>
            <ul className="learning-details">
              {(['language', 'format', 'access'] as const).map((key) => <li key={key}>{t(`intro.${key}`)}</li>)}
            </ul>
            <Link className="home-link" to="/about">{t('intro.about')} →</Link>
          </div>
          <div className="col-lg-6">
            <div className="ratio ratio-16x9 rounded-xl overflow-hidden shadow-soft">
              <YouTubeFacade id="ey3lX6OpVps" title={t('intro.video')} />
            </div>
            <details className="extra-video" onToggle={({ currentTarget }) => {
              if (!currentTarget.open) currentTarget.querySelector('video')?.pause();
            }}>
              <summary>{t('intro.more')}</summary>
              <video controls preload="none" aria-label={t('intro.more')} src="/images/videos/video.mp4" />
            </details>
          </div>
        </div>
      </section>

      <section className="section free-study" aria-labelledby="free-classes">
        <div className="container">
          <h2 id="free-classes">{t('free.title')}</h2>
          <ul>
            {t('free.classes', { returnObjects: true }).map((name) => <li key={name}>{name}</li>)}
          </ul>
          <Link className="btn home-button" to="/courses">{courseText('browse')} →</Link>
          <div className="home-more">
            <Link className="home-link" to="/books">{t('more.books')} →</Link>
            <Link className="home-link" to="/programs">{t('more.programmes')} →</Link>
          </div>
        </div>
      </section>
      <VisitorBand />
    </>
  );
}

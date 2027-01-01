import { useQuery } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { BookSummary, CourseVideo } from '@shared/types/catalog';
import { formatRupees } from '@shared/utils/text';
import { courseDetailApi } from '@/api/catalog';
import { ApiError } from '@/api/client';
import { AwardChips } from '@/components/books/AwardChips';
import { PageError } from '@/components/common/PageState';
import { Seo } from '@/components/common/Seo';
import { CoursePrice, LessonCount } from '@/components/courses/CourseCard';
import { confirmPurchase, loginRequired, purchaseRequired } from '@/components/courses/dialogs';
import { LessonRow } from '@/components/courses/LessonList';
import { PlaylistModal } from '@/components/courses/PlaylistModal';
import { FitImage, Spinner } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import NotFoundPage from '@/pages/NotFoundPage';
import { longDate, nl2lines } from '@/utils/format';

const LIST_SIZE = 12;

/** Course details (course_details.php). */
export default function CourseDetailPage() {
  const { t } = useTranslation('courses');
  const { t: tc } = useTranslation();
  const { slug = '' } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [playlist, setPlaylist] = useState<{ startWith?: string } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const { data, isLoading, error } = useQuery({ queryKey: ['course', slug, Boolean(user)], queryFn: () => courseDetailApi.get(slug) });
  const { data: lessons } = useQuery({ queryKey: ['course-videos', slug, Boolean(user)], queryFn: () => courseDetailApi.videos(slug) });
  const onClose = useCallback(() => setPlaylist(null), []);

  if (isLoading) return <Spinner page />;
  if (error instanceof ApiError && error.status === 404) return <NotFoundPage />;
  if (error || !data) return <PageError error={error} />;
  const { course, books, purchase } = data;
  const priceText = formatRupees(course.price);
  const loginLink = { to: '/login', state: { from: { pathname: `/courses/${course.slug}` } } };
  const goPay = () => navigate(`/courses/${course.slug}/payment`);
  const openLessons = () => setPlaylist({});
  const shown = showAll ? lessons : lessons?.slice(0, LIST_SIZE);
  const owned = Boolean(purchase?.canWatch);
  const pending = !owned && purchase?.status === 'pending';
  /** Nothing to sell yet. A customer who has already paid keeps the normal buttons. */
  const comingSoon = course.videoCount === 0 && !owned && !pending;

  async function onBuy() {
    if (await confirmPurchase(course.title, priceText, course.videoCount, course.hasCertificate)) goPay();
  }

  async function onLesson(lesson: CourseVideo) {
    if (!user) {
      if (await loginRequired()) navigate(loginLink.to, { state: loginLink.state });
    } else if (lesson.canAccess) {
      setPlaylist({ startWith: lesson.id });
    } else if (!pending && (await purchaseRequired(priceText, course.videoCount))) {
      goPay();
    }
  }

  return (
    <>
      <Seo title={course.title} description={course.description.replace(/\s+/g, ' ').trim().slice(0, 160)} />
      <section className="page-hero compact">
        <div className="container position-relative" style={{ zIndex: 1 }}>
          <nav className="crumbs" aria-label={tc('breadcrumb')}>
            <Link to="/">{tc('home')}</Link>
            <span>
              <Link to="/courses">{t('title')}</Link>
            </span>
            <span>{course.title}</span>
          </nav>
          <div className="row g-5 align-items-center">
            <div className="col-md-7">
              <div className="eyebrow">{t(`typeOne.${course.type}`)}</div>
              <h1 className="deva">{course.title}</h1>
              <ul className="meta-list mt-3">
                <li>
                  <i className="fa fa-list-ul"></i>
                  <LessonCount count={course.videoCount} />
                </li>
                <li>
                  <i className="fa fa-calendar-check"></i>
                  {t('access')}
                </li>
                {course.hasCertificate && (
                  <li>
                    <i className="fa fa-certificate"></i>
                    {t('certificate')}
                  </li>
                )}
                {course.level && (
                  <li>
                    <i className="fa fa-signal"></i>
                    {course.level}
                  </li>
                )}
              </ul>
            </div>
            <div className="col-md-5">
              <div className="split-media" style={{ aspectRatio: '16 / 10' }}>
                <FitImage src={course.image} />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="row g-5">
            <div className="col-lg-8">
              <div className="card-flat prose deva-text mb-4">
                <h2 className="h4 mb-3">{t('aboutTitle')}</h2>
                {nl2lines(course.description).map((line, i) => (
                  <span key={i}>
                    {i > 0 && <br />}
                    {line}
                  </span>
                ))}
              </div>

              {books.length > 0 && (
                <div className="card-flat mb-4" id="courseBooks">
                  <h2 className="h4 mb-3">{t('booksTitle', { count: books.length })}</h2>
                  <div className="d-grid gap-3">
                    {books.map((b) => (
                      <CourseBook key={b.id} book={b} />
                    ))}
                  </div>
                </div>
              )}

              <div className="card-flat">
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                  <h2 className="h4 mb-0">{t('contentTitle')}</h2>
                  {course.videoCount > 0 && (
                    <span className="text-muted small">
                      <LessonCount count={course.videoCount} />
                    </span>
                  )}
                </div>
                {lessons?.length === 0 && <p className="text-muted mb-0">{t('lessonsLater')}</p>}
                <div className="d-grid gap-1">
                  {shown?.map((l) => (
                    <LessonRow key={l.id} lesson={l} onOpen={onLesson} />
                  ))}
                </div>
                {lessons && lessons.length > LIST_SIZE && (
                  <button type="button" className="btn btn-light btn-sm mt-3" onClick={() => setShowAll((s) => !s)}>
                    {showAll ? t('showFewer') : t('showAll', { count: lessons.length })}
                  </button>
                )}
              </div>
            </div>

            <div className="col-lg-4">
              <div className="card-flat sticky-aside">
                <div className="d-flex align-items-baseline gap-2 flex-wrap mb-1">
                  <CoursePrice course={course} large />
                </div>
                <p className="small text-muted">{t('oneTime')}</p>

                <div className="d-grid gap-2 mb-3">
                  {comingSoon ? (
                    <>
                      <button type="button" className="btn btn-secondary btn-lg" disabled>
                        <i className="fa fa-clock"></i> {t('soon')}
                      </button>
                      <p className="small text-muted mb-0">{t('soonNote')}</p>
                    </>
                  ) : !user ? (
                    <>
                      <Link {...loginLink} className="btn btn-primary btn-lg">
                        <i className="fa fa-shopping-cart"></i> {t('loginBuy')}
                      </Link>
                      <Link {...loginLink} className="btn btn-light">
                        <i className="fa fa-play-circle text-saffron"></i> {t('loginPreview')}
                      </Link>
                    </>
                  ) : owned ? (
                    <>
                      <button type="button" className="btn btn-success btn-lg view-playlist" onClick={openLessons}>
                        <i className="fa fa-play-circle"></i> {t('start')}
                      </button>
                      <Link to="/my-courses" className="btn btn-light">
                        {t('mine')}
                      </Link>
                    </>
                  ) : (
                    <>
                      {pending ? (
                        <button type="button" className="btn btn-secondary btn-lg" disabled>
                          <i className="fa fa-clock"></i> {t('paymentPending')}
                        </button>
                      ) : (
                        <button type="button" className="btn btn-primary btn-lg" id="buyNowBtn" onClick={onBuy}>
                          <i className="fa fa-shopping-cart"></i> {t('buy')}
                        </button>
                      )}
                      <button type="button" className="btn btn-light view-playlist" onClick={openLessons}>
                        <i className="fa fa-play-circle text-saffron"></i> {t('view')}
                      </button>
                    </>
                  )}
                </div>
                {purchase?.expiresAt && owned && (
                  <p className="small text-muted">
                    <i className="fa fa-calendar-check text-sage me-1"></i> {t('until', { date: longDate(purchase.expiresAt) })}
                  </p>
                )}
                {purchase?.expiresAt && !owned && !pending && (
                  <div className="alert alert-warning small">
                    {t('ended', { date: longDate(purchase.expiresAt) })} {!comingSoon && t('endedAgain')}
                  </div>
                )}
                {purchase?.status === 'rejected' && !owned && (
                  <div className="alert alert-danger small">
                    {t('rejected')} {!comingSoon && t('rejectedAgain')}
                  </div>
                )}
                <h3 className="h6 mt-4 mb-3">{t('getTitle')}</h3>
                <ul className="check-list small">
                  <li>{course.videoCount > 0 ? t('getLessons', { count: course.videoCount }) : t('access')}</li>
                  <li>{t('getResources')}</li>
                  {course.hasCertificate && <li>{t('getCertificate')}</li>}
                  <li>{t('getSupport')}</li>
                  <li>{t('getDevices')}</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>
      {/* Phones and tablets: the purchase card sits below the long description, so keep the main action in reach. */}
      <div className="mobile-cta-bar" role="region" aria-label={t('purchaseBar')}>
        {owned ? (
          <>
            <span className="fw-600 text-ink small">
              <i className="fa fa-check-circle text-sage me-1"></i>
              {t('owned')}
            </span>
            <button type="button" className="btn btn-success" onClick={openLessons}>
              <i className="fa fa-play-circle"></i> {t('continue')}
            </button>
          </>
        ) : (
          <>
            <div className="min-w-0">
              <span className="cta-label">{t(pending ? 'paymentPending' : comingSoon ? 'lessonsSoon' : 'oneTimeShort')}</span>
              <span className="price">{priceText}</span>
              {course.discountPercent > 0 && <span className="price-old ms-2">{formatRupees(course.originalPrice, false)}</span>}
            </div>
            {comingSoon ? (
              <button type="button" className="btn btn-secondary" disabled>
                {t('soon')}
              </button>
            ) : !user ? (
              <Link {...loginLink} className="btn btn-primary">
                <i className="fa fa-shopping-cart"></i> {t('loginBuyShort')}
              </Link>
            ) : pending ? (
              <button type="button" className="btn btn-light" onClick={openLessons}>
                <i className="fa fa-play-circle text-saffron"></i> {t('view')}
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={onBuy}>
                <i className="fa fa-shopping-cart"></i> {t('enroll')}
              </button>
            )}
          </>
        )}
      </div>
      <PlaylistModal course={playlist && course} startWith={playlist?.startWith} onClose={onClose} onPurchase={goPay} />
    </>
  );
}

function CourseBook({ book }: { book: BookSummary }) {
  const { t } = useTranslation('courses');
  return (
    <div className="course-book">
      <Link to={`/books/${book.slug}`} className="cover-frame" tabIndex={-1} aria-hidden="true">
        <FitImage src={book.cover} loading="lazy" />
      </Link>
      <div className="min-w-0">
        <h3 className="h5 mb-1 deva">{book.title}</h3>
        {book.author && <p className="small text-muted mb-2">{t('by', { name: book.author })}</p>}
        <AwardChips awards={book.awards} className="mb-2" />
        <Link to={`/books/${book.slug}`} className="btn btn-light btn-sm">
          {t('viewBook')}
          <span className="visually-hidden">: {book.title}</span>
        </Link>
      </div>
    </div>
  );
}

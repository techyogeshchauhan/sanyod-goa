import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { COURSE_TYPES } from '@shared/constants';
import type { CourseSummary } from '@shared/types/course';
import { libraryApi, paymentsApi } from '@/api/catalog';
import { coursesApi } from '@/api/courses';
import { PageError } from '@/components/common/PageState';
import { Seo } from '@/components/common/Seo';
import { CourseCard } from '@/components/courses/CourseCard';
import { loginRequired } from '@/components/courses/dialogs';
import { PlaylistModal } from '@/components/courses/PlaylistModal';
import { EmptyState, PageHero, Spinner } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';

type CourseState = 'none' | 'pending' | 'owned';

/** Courses (courses.php): catalogue with a look at the lessons and the purchase status. */
export default function CoursesPage() {
  const { t } = useTranslation('courses');
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState<CourseSummary | null>(null);
  const { data: courses, isLoading, error } = useQuery({ queryKey: ['courses'], queryFn: coursesApi.list });
  const { data: owned } = useQuery({ queryKey: ['library', 'courses'], queryFn: libraryApi.courses, enabled: Boolean(user) });
  const { data: payments } = useQuery({ queryKey: ['payments'], queryFn: paymentsApi.mine, enabled: Boolean(user) });

  const ownedIds = useMemo(() => new Set(owned?.filter((c) => !c.hasEnded).map((c) => c.id)), [owned]);
  const pendingSlugs = useMemo(
    () => new Set(payments?.filter((p) => p.itemType === 'course' && p.status === 'pending').map((p) => p.itemSlug)),
    [payments],
  );
  const stateOf = (c: CourseSummary): CourseState => (ownedIds.has(c.id) ? 'owned' : pendingSlugs.has(c.slug) ? 'pending' : 'none');
  // The filter only appears when there is something to choose; ?type=book can be linked to.
  const types = COURSE_TYPES.filter((type) => courses?.some((c) => c.type === type));
  const active = types.length > 1 ? types.find((type) => type === params.get('type')) : undefined;
  const shown = courses?.filter((c) => !active || c.type === active);

  async function onLessons(course: CourseSummary) {
    if (user) return setOpen(course);
    if (await loginRequired()) navigate('/login', { state: { from: { pathname: '/courses' } } });
  }
  const onClose = useCallback(() => setOpen(null), []);

  return (
    <>
      <Seo title={t('title')} description={t('lead')} />
      <PageHero
        crumbs={[{ label: t('title') }]}
        eyebrow={t('title')}
        title={t('heroTitle')}
        lead={t('lead')}
        actions={
          user ? (
            <Link to="/my-courses" className="btn btn-light">
              <i className="fas fa-play-circle text-saffron"></i> {t('mine')}
            </Link>
          ) : (
            <Link to="/login" className="btn btn-primary">
              <i className="fas fa-sign-in-alt"></i> {t('loginAccess')}
            </Link>
          )
        }
      />
      <section className="section">
        <div className="container">
          {isLoading && <Spinner page />}
          {error && <PageError error={error} />}
          {courses && courses.length === 0 && <EmptyState icon="fas fa-graduation-cap" title={t('emptyTitle')} text={t('emptyText')} />}
          {types.length > 1 && (
            <div className="segmented mb-4" role="group" aria-label={t('types')}>
              {[undefined, ...types].map((type) => (
                <button key={type ?? 'all'} type="button" aria-pressed={active === type} className={active === type ? 'active' : ''} onClick={() => setParams(type ? { type } : {}, { replace: true, preventScrollReset: true })}>
                  {type ? t(`type.${type}`) : t('all')}
                </button>
              ))}
            </div>
          )}
          <div className="row g-4">
            {shown?.map((course) => {
              const state = stateOf(course);
              const onSale = course.videoCount > 0;
              return (
                <div className="col-md-6 col-lg-4" key={course.id}>
                  <CourseCard
                    course={course}
                    tag={state === 'owned' ? <span className="chip sage">{t('purchased')}</span> : state === 'pending' ? <span className="chip gold">{t('pending')}</span> : undefined}
                  >
                    {onSale && (
                      <button className="btn btn-light btn-sm view-playlist" type="button" onClick={() => onLessons(course)}>
                        <i className="fa fa-play-circle text-saffron"></i> {t(state === 'owned' ? 'open' : 'view')}
                      </button>
                    )}
                    {onSale && !user ? (
                      <Link to="/login" state={{ from: { pathname: `/courses/${course.slug}` } }} className="btn btn-primary btn-sm">
                        {t('loginBuyShort')}
                      </Link>
                    ) : (
                      <Link to={`/courses/${course.slug}`} className={`btn btn-sm ${onSale && state === 'none' ? 'btn-primary' : 'btn-outline-primary'}`}>
                        {t(onSale && state === 'none' ? 'buyShort' : 'details')}
                      </Link>
                    )}
                  </CourseCard>
                </div>
              );
            })}
          </div>
        </div>
      </section>
      <PlaylistModal course={open} onClose={onClose} onPurchase={(slug) => navigate(`/courses/${slug}`)} />
    </>
  );
}

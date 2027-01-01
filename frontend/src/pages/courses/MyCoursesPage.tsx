import { useQuery } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { LibraryCourse } from '@shared/types/catalog';
import { libraryApi, paymentsApi } from '@/api/catalog';
import { CourseCard } from '@/components/courses/CourseCard';
import { PlaylistModal } from '@/components/courses/PlaylistModal';
import { PageError } from '@/components/common/PageState';
import { Seo } from '@/components/common/Seo';
import { EmptyState, PageHero, Spinner } from '@/components/ui';
import { longDate } from '@/utils/format';

/** My Courses (my_courses.php showed a PHP warning on live, so this page is new). */
export default function MyCoursesPage() {
  const { t } = useTranslation('courses');
  const [open, setOpen] = useState<LibraryCourse | null>(null);
  const { data: courses, isLoading, error } = useQuery({ queryKey: ['library', 'courses'], queryFn: libraryApi.courses });
  const { data: payments } = useQuery({ queryKey: ['payments'], queryFn: paymentsApi.mine });
  const pending = payments?.filter((p) => p.itemType === 'course' && p.status === 'pending') ?? [];
  const onClose = useCallback(() => setOpen(null), []);
  const dates = (c: LibraryCourse) =>
    c.hasEnded
      ? t('my.endedOn', { date: longDate(c.expiresAt) })
      : [t('my.purchasedOn', { date: longDate(c.purchasedAt) }), c.expiresAt && t('my.until', { date: longDate(c.expiresAt) })].filter(Boolean).join(' · ');

  return (
    <>
      <Seo title={t('mine')} />
      <PageHero
        compact
        crumbs={[{ label: t('mine') }]}
        eyebrow={t('my.eyebrow')}
        title={t('my.title')}
        lead={t('my.lead')}
        actions={
          <Link to="/courses" className="btn btn-primary">
            <i className="fa fa-graduation-cap"></i> {t('browse')}
          </Link>
        }
      />
      <section className="section">
        <div className="container">
          {pending.length > 0 && (
            <div className="alert alert-warning">
              <i className="fa fa-clock me-1"></i> {t('my.review', { titles: pending.map((p) => p.itemTitle).join(', ') })}
            </div>
          )}
          {isLoading && <Spinner page />}
          {error && <PageError error={error} />}
          {courses && courses.length === 0 && (
            <EmptyState icon="fas fa-graduation-cap" title={t('emptyTitle')} text={t('my.emptyText')}>
              <Link to="/courses" className="btn btn-primary">
                {t('browse')}
              </Link>
            </EmptyState>
          )}
          <div className="row g-4">
            {courses?.map((course) => (
              <div className="col-md-6 col-lg-4" key={course.id}>
                <CourseCard
                  course={course}
                  tag={course.hasEnded ? <span className="chip muted">{t('my.ended')}</span> : <span className="chip sage">{t('purchased')}</span>}
                  meta={
                    <p className="small text-muted mb-3">
                      <i className={`fa ${course.hasEnded ? 'fa-calendar-times' : 'fa-calendar-check text-sage'} me-1`}></i> {dates(course)}
                    </p>
                  }
                >
                  {course.hasEnded ? (
                    <Link to={`/courses/${course.slug}`} className="btn btn-primary btn-sm">
                      {t('my.again')}
                    </Link>
                  ) : (
                    <>
                      <button type="button" className="btn btn-primary btn-sm view-playlist" onClick={() => setOpen(course)}>
                        <i className="fa fa-play-circle"></i> {t('open')}
                      </button>
                      <Link to={`/courses/${course.slug}`} className="btn btn-light btn-sm">
                        {t('details')}
                      </Link>
                    </>
                  )}
                </CourseCard>
              </div>
            ))}
          </div>
        </div>
      </section>
      <PlaylistModal course={open} onClose={onClose} onPurchase={() => undefined} />
    </>
  );
}

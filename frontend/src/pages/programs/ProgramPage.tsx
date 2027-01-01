import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { eventsApi } from '@/api/catalog';
import { ApiError } from '@/api/client';
import { PageError } from '@/components/common/PageState';
import { RichText } from '@/components/common/RichText';
import { Seo } from '@/components/common/Seo';
import { MedicalNote } from '@/components/health/MedicalNote';
import { BookingPanel } from '@/components/programs/BookingPanel';
import { EventImage, EventMeta, EventPrice } from '@/components/programs/EventCard';
import { PageHero, Spinner } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import NotFoundPage from '@/pages/NotFoundPage';
import { topicPath } from '@/utils/topics';

/** One programme: its own address to share, the full description and the booking. */
export default function ProgramPage() {
  const { t } = useTranslation('programs');
  const { slug = '' } = useParams();
  const { user } = useAuth();
  const { data, isLoading, error } = useQuery({ queryKey: ['event', slug, user?.id ?? null], queryFn: () => eventsApi.get(slug) });

  if (isLoading) return <Spinner page />;
  if (error instanceof ApiError && error.status === 404) return <NotFoundPage />;
  if (error || !data) return <PageError error={error} />;
  const { event, booking, state } = data;

  return (
    <>
      <Seo title={event.title} description={event.description} />
      <PageHero compact crumbs={[{ label: t('title'), to: '/programs' }, { label: event.title }]} eyebrow={t(`${event.category}.nav`)} title={event.title} lead={event.description}>
        <EventMeta event={event} className="mt-3" />
      </PageHero>
      <section className="section">
        <div className="container">
          <div className="row g-4 g-lg-5">
            <div className="col-lg-7">
              <div className="split-media mb-4" style={{ aspectRatio: '16 / 10' }}>
                {event.badge && <span className="chip solid media-tag">{event.badge}</span>}
                <EventImage event={event} lazy={false} />
              </div>
              {event.details && (
                <div className="prose mb-4">
                  <h2 className="h3">{t('about')}</h2>
                  <RichText text={event.details} />
                </div>
              )}
              {event.topics.length > 0 && (
                <div className="d-flex flex-wrap align-items-center gap-2 mb-4">
                  <span className="small text-muted">{t('topics')}:</span>
                  {event.topics.map((topic) => (
                    <Link key={topic.slug} to={topicPath(topic.section, topic.slug)} className="btn btn-light btn-sm">
                      {topic.title}
                    </Link>
                  ))}
                </div>
              )}
              {event.topics.some((topic) => topic.section === 'health') && <MedicalNote />}
            </div>
            <div className="col-lg-5">
              <div className="sticky-aside">
                <BookingPanel data={data} />
              </div>
            </div>
          </div>
        </div>
      </section>
      {state === 'open' && !booking && (
        <div className="mobile-cta-bar" role="region" aria-label={t('booking.title')}>
          <div className="min-w-0">
            <span className="cta-label">{t('price')}</span>
            <EventPrice price={event.price} />
          </div>
          <a href="#booking" className="btn btn-primary">
            {t(event.ctaLabel === 'Enroll Now' ? 'enroll' : 'book')}
          </a>
        </div>
      )}
    </>
  );
}

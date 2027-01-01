import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { EVENT_CATEGORIES } from '@shared/constants';
import type { EventBookingSummary, EventCategory } from '@shared/types/catalog';
import { eventsApi } from '@/api/catalog';
import { PageError } from '@/components/common/PageState';
import { Seo } from '@/components/common/Seo';
import { EventGrid, eventPath } from '@/components/programs/EventCard';
import { EmptyState, PageHero, Section, Spinner, StatusChip } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';

const ICON: Record<EventCategory, string> = { retreat: 'fas fa-mountain', seminar: 'fas fa-chalkboard-teacher', online: 'fas fa-laptop' };

/** Programmes (programes.php): public list by type; booking happens on the programme's own page. */
export default function ProgramsPage() {
  const { t } = useTranslation('programs');
  const { user } = useAuth();
  const [chosen, setChosen] = useState<EventCategory | null>(null);
  const { data: events, isLoading, error } = useQuery({ queryKey: ['events'], queryFn: eventsApi.list });
  const { data: bookings } = useQuery({ queryKey: ['event-bookings', user?.id ?? null], queryFn: eventsApi.myBookings, enabled: Boolean(user) });
  const mine = bookings?.filter((b) => b.status !== 'cancelled') ?? [];
  // Until the visitor picks a type, show the first one that has programmes.
  const active = chosen ?? EVENT_CATEGORIES.find((c) => events?.some((e) => e.category === c)) ?? EVENT_CATEGORIES[0];
  const list = events?.filter((e) => e.category === active) ?? [];

  return (
    <>
      <Seo title={t('title')} description={t('lead')} />
      <PageHero crumbs={[{ label: t('title') }]} eyebrow={t('title')} title={t('heroTitle')} lead={t('lead')} />
      {user && mine.length > 0 && (
        <Section size="sm" tone="white">
          <h2 className="h4 mb-3">{t('myBookings')}</h2>
          <div className="card-flat">
            {mine.map((b) => (
              <BookingRow key={b.id} booking={b} />
            ))}
          </div>
        </Section>
      )}
      <section className="section">
        <div className="container">
          <div className="segmented mb-4" role="tablist" aria-label={t('types')}>
            {EVENT_CATEGORIES.map((c) => (
              <button key={c} type="button" role="tab" aria-selected={active === c} data-category={c} className={active === c ? 'active' : ''} onClick={() => setChosen(c)}>
                <i className={ICON[c]}></i> {t(`${c}.nav`)}
              </button>
            ))}
          </div>

          {error && <PageError error={error} />}

          <div id={active} role="tabpanel">
            <h2 className="h3 mb-1">{t(`${active}.title`)}</h2>
            <p className="text-muted mb-4">{t(`${active}.subtitle`)}</p>
            {isLoading && <Spinner page />}
            {events && list.length === 0 && <EmptyState icon="far fa-calendar-alt" title={t('soonTitle')} text={t('soonText')} />}
            <EventGrid events={list} />
          </div>
        </div>
      </section>
    </>
  );
}

function BookingRow({ booking: b }: { booking: EventBookingSummary }) {
  const { t } = useTranslation('programs');
  return (
    <div className="booking-row">
      <div className="min-w-0 flex-grow-1">
        <Link to={eventPath(b.eventSlug)} className="fw-600 text-ink">
          {b.eventTitle}
        </Link>
        <div className="small text-muted">{[b.dateText, b.timeText].filter(Boolean).join(' · ')}</div>
      </div>
      <StatusChip status={b.status} label={t(`status.${b.status}`)} />
      {b.joinUrl && (
        <a href={b.joinUrl} target="_blank" rel="noopener noreferrer" className="btn btn-success btn-sm">
          <i className="fas fa-video"></i> {t('join')}
        </a>
      )}
    </div>
  );
}

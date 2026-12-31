import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { EventSummary } from '@shared/types/catalog';
import { FitImage } from '@/components/ui';
import { rupeesGrouped } from '@/utils/format';

// Shown when a programme has no image (or its file is missing).
const PLACEHOLDER =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 340"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3d3a8c"/><stop offset="1" stop-color="#d9822b"/></linearGradient></defs><rect width="600" height="340" fill="url(#g)"/><text x="300" y="190" font-size="64" text-anchor="middle" fill="rgba(255,255,255,0.85)" font-family="serif">ॐ</text></svg>',
  );

export const eventPath = (slug: string) => `/programs/${slug}`;

/** The programme's poster, shown whole. A missing file falls back to the placeholder. */
export function EventImage({ event, lazy = true }: { event: EventSummary; lazy?: boolean }) {
  const [failed, setFailed] = useState(false);
  // The placeholder has no edges worth keeping, so it fills the frame.
  if (failed || !event.image) return <img src={PLACEHOLDER} alt={event.title} style={{ objectFit: 'cover' }} />;
  return <FitImage src={event.image} alt={event.title} loading={lazy ? 'lazy' : undefined} onError={() => setFailed(true)} />;
}

/** "₹2,999.00", or "Free". */
export function EventPrice({ price }: { price: number }) {
  const { t } = useTranslation('programs');
  return <span className="price">{price > 0 ? rupeesGrouped(price) : t('free')}</span>;
}

/** Date, time, place and duration; only what is known. */
export function EventMeta({ event, className = '' }: { event: EventSummary; className?: string }) {
  const { t } = useTranslation('programs');
  const online = event.category === 'online';
  const items = [
    { icon: 'far fa-calendar-alt', text: event.dateText },
    { icon: 'far fa-clock', text: event.timeText === 'Flexible' ? t('flexible') : event.timeText },
    // "Online" next to the date "Online - Anytime" would say the same twice.
    { icon: 'fas fa-map-marker-alt', text: event.location || (online ? t('onlinePlace') : '') },
    { icon: 'far fa-calendar-check', text: event.durationText && t('duration', { text: event.durationText }) },
  ].filter((m) => m.text);
  return (
    <ul className={`meta-list ${className}`}>
      {items.map((m) => (
        <li key={m.icon}>
          <i className={m.icon}></i> {m.text}
        </li>
      ))}
    </ul>
  );
}

function EventCard({ event }: { event: EventSummary }) {
  const { t } = useTranslation('programs');
  return (
    <article className="card-soft card-media hover reveal">
      <Link to={eventPath(event.slug)} className="media media-4x3" tabIndex={-1} aria-hidden="true">
        {event.badge && <span className="chip solid media-tag">{event.badge}</span>}
        <EventImage event={event} />
      </Link>
      <div className="body">
        <h3 className="h4">
          <Link to={eventPath(event.slug)} className="text-ink">
            {event.title}
          </Link>
        </h3>
        <p className="text-muted small">{event.description}</p>
        <EventMeta event={event} className="flex-column align-items-start gap-1 mb-3" />
        <div className="mt-auto">
          <div className="d-flex justify-content-between align-items-end gap-2 mb-3">
            <EventPrice price={event.price} />
            <span className="small text-muted">
              {event.enrolledCount > 0 && (
                <>
                  <i className="fas fa-users me-1"></i>
                  {t('enrolled', { count: event.enrolledCount })}
                </>
              )}
              {event.rating != null && (
                <>
                  {event.enrolledCount > 0 && ' · '}
                  {event.rating} <i className="fas fa-star text-saffron"></i>
                </>
              )}
            </span>
          </div>
          <Link to={eventPath(event.slug)} className="btn btn-primary btn-booking w-100">
            {t(event.ctaLabel === 'Enroll Now' ? 'enroll' : 'book')}
            <span className="visually-hidden">: {event.title}</span>
          </Link>
        </div>
      </div>
    </article>
  );
}

export function EventGrid({ events }: { events: EventSummary[] }) {
  return (
    <div className="row g-4">
      {events.map((e) => (
        <div className={events.length === 2 ? 'col-md-6' : 'col-md-6 col-lg-4'} key={e.id}>
          <EventCard event={e} />
        </div>
      ))}
    </div>
  );
}

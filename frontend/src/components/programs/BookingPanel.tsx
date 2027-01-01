import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { freeBookingSchema, paidBookingSchema, type EventBookingInput } from '@shared/schemas/purchases';
import type { EventDetailResponse, MyBooking } from '@shared/types/catalog';
import { canPay } from '@shared/utils/upi';
import { eventsApi } from '@/api/catalog';
import { FieldError } from '@/components/common/FieldError';
import { TermsNote } from '@/components/common/TermsNote';
import { UpiPayBox } from '@/components/payments/UpiPayBox';
import { useAuth } from '@/providers/AuthProvider';
import type { FromState } from '@/routes/guards';
import { applyApiError } from '@/utils/forms';
import { mobileDigits } from '@/utils/format';
import { eventPath, EventPrice } from './EventCard';

/** Everything about booking one programme: the form, or why there is none, and the viewer's own booking. */
export function BookingPanel({ data }: { data: EventDetailResponse }) {
  const { t } = useTranslation('programs');
  const { user } = useAuth();
  const { event, booking, state } = data;
  const [another, setAnother] = useState(false);
  const [justBooked, setJustBooked] = useState(false);
  const status = useRef<HTMLDivElement>(null);
  const showForm = state === 'open' && (!booking || another);

  // The form above it disappears, so take the reader (and screen readers) to the result.
  useEffect(() => {
    if (!justBooked || !booking) return;
    setJustBooked(false);
    status.current?.focus();
    status.current?.scrollIntoView({ block: 'center' });
  }, [justBooked, booking]);

  return (
    <div className="card-flat" id="booking">
      <div className="d-flex justify-content-between align-items-baseline gap-2 mb-3">
        <h2 className="h4 mb-0">{t('booking.title')}</h2>
        <EventPrice price={event.price} />
      </div>
      {booking && (
        <div ref={status} tabIndex={-1} className="booking-result">
          <BookingStatus booking={booking} online={event.category === 'online'} />
        </div>
      )}
      {!booking && state !== 'open' && (
        <Note icon={state === 'full' ? 'fas fa-users' : 'far fa-calendar-times'} title={t(state === 'full' ? 'booking.fullTitle' : 'booking.closedTitle')} text={t(state === 'full' ? 'booking.fullText' : 'booking.closedText')}>
          {state === 'full' ? (
            <Link to="/contact" className="btn btn-light btn-sm">
              {t('booking.contact')}
            </Link>
          ) : (
            <Link to="/programs" className="btn btn-light btn-sm">
              {t('all')}
            </Link>
          )}
        </Note>
      )}
      {showForm &&
        (user ? (
          <BookingForm
            data={data}
            onBooked={() => {
              setAnother(false);
              setJustBooked(true);
            }}
          />
        ) : (
          <>
            <Link to="/login" state={{ from: { pathname: eventPath(event.slug) } } satisfies FromState} className="btn btn-primary btn-lg w-100">
              <i className="fas fa-sign-in-alt"></i> {t('booking.login')}
            </Link>
            <p className="small text-muted mt-2 mb-0">{t('booking.loginNote')}</p>
          </>
        ))}
      {booking && event.price > 0 && state === 'open' && !another && (
        <button type="button" className="btn btn-light btn-sm mt-3" onClick={() => setAnother(true)}>
          <i className="fas fa-plus"></i> {t('booking.another')}
        </button>
      )}
    </div>
  );
}

function Note({ icon, title, text, children }: { icon: string; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="alert alert-light mb-0">
      <p className="fw-600 text-ink mb-1">
        <i className={`${icon} me-1`}></i> {title}
      </p>
      <p className={children ? 'mb-3' : 'mb-0'}>{text}</p>
      {children}
    </div>
  );
}

function BookingStatus({ booking, online }: { booking: MyBooking; online: boolean }) {
  const { t } = useTranslation('programs');
  if (booking.status !== 'confirmed') {
    return (
      <div className="alert alert-warning booking-status mb-0">
        <p className="fw-600 mb-1">
          <i className="far fa-clock me-1"></i> {t('booking.pendingTitle')}
        </p>
        <p className="mb-0">{t('booking.pendingText')}</p>
      </div>
    );
  }
  return (
    <div className="alert alert-success booking-status mb-0">
      <p className="fw-600 mb-1">
        <i className="fas fa-check-circle me-1"></i> {t('booking.confirmedTitle')}
      </p>
      <p className="mb-0">{t('booking.confirmedText')}</p>
      {booking.joinUrl ? (
        <>
          <a href={booking.joinUrl} target="_blank" rel="noopener noreferrer" className="btn btn-success mt-3">
            <i className="fas fa-video"></i> {t('join')}
          </a>
          <p className="small mt-2 mb-0">{t('booking.linkNote')}</p>
        </>
      ) : (
        online && <p className="small mt-2 mb-0">{t('booking.linkLater')}</p>
      )}
    </div>
  );
}

type FormValues = Omit<EventBookingInput, 'eventSlug'>;
const freeForm = freeBookingSchema.omit({ eventSlug: true });
const paidForm = paidBookingSchema.omit({ eventSlug: true });

function BookingForm({ data: { event, payTo }, onBooked }: { data: EventDetailResponse; onBooked: () => void }) {
  const { t } = useTranslation('programs');
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isFree = event.price === 0;
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(isFree ? freeForm : paidForm) as Resolver<FormValues>,
    defaultValues: { name: user?.name ?? '', email: user?.email ?? '', phone: '', ...(isFree ? {} : { upiTransactionId: '' }) },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFailure(null);
    try {
      await eventsApi.book({ ...values, eventSlug: event.slug });
      // The page then shows the new booking instead of this form.
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['event', event.slug] }), queryClient.invalidateQueries({ queryKey: ['event-bookings'] })]);
      onBooked();
    } catch (err) {
      setFailure(applyApiError(err, setError));
    }
  });

  return (
    <form id="bookingForm" onSubmit={onSubmit} noValidate className="d-grid gap-3">
      {!isFree && (
        <div>
          <UpiPayBox payTo={payTo} amount={event.price} note={event.slug} />
          <p className="small text-muted mb-0">{t('booking.payFirst')}</p>
        </div>
      )}
      {failure && (
        <div className="alert alert-danger mb-0" role="alert">
          {failure}
        </div>
      )}
      {!isFree && (
        <div>
          <label className="form-label" htmlFor="transaction_id">{t('booking.transactionId')}</label>
          <input type="text" className="form-control" id="transaction_id" autoComplete="off" placeholder={t('booking.transactionHint')} {...register('upiTransactionId')} />
          <FieldError message={errors.upiTransactionId?.message} />
        </div>
      )}
      <div>
        <label className="form-label" htmlFor="user_name">{t('booking.name')}</label>
        <input type="text" className="form-control" id="user_name" autoComplete="name" placeholder={t('booking.nameHint')} {...register('name')} />
        <FieldError message={errors.name?.message} />
      </div>
      <div>
        <label className="form-label" htmlFor="user_email">{t('booking.email')}</label>
        <input type="email" className="form-control" id="user_email" autoComplete="email" placeholder={t('booking.emailHint')} {...register('email')} />
        <FieldError message={errors.email?.message} />
      </div>
      <div>
        <label className="form-label" htmlFor="user_phone">{t('booking.phone')}</label>
        <input
          type="tel"
          inputMode="numeric"
          className="form-control"
          id="user_phone"
          autoComplete="tel-national"
          placeholder={t('booking.phoneHint')}
          {...register('phone', { onChange: (e) => (e.target.value = mobileDigits(e.target.value)) })}
        />
        <FieldError message={errors.phone?.message} />
      </div>
      <button type="submit" className="btn btn-primary btn-lg w-100" disabled={isSubmitting || (!isFree && !canPay(payTo))}>
        {isSubmitting ? (
          <>
            <span className="spinner-border spinner-border-sm" aria-hidden="true"></span> {t('booking.submitting')}
          </>
        ) : (
          <>
            <i className="fas fa-check-circle"></i> {t(isFree ? 'booking.submitFree' : 'booking.submitPaid')}
          </>
        )}
      </button>
      <TermsNote kind="booking" />
    </form>
  );
}

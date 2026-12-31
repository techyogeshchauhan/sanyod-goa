import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { PREFERRED_MENTORS } from '@shared/constants';
import { guidanceRequestSchema, type GuidanceRequestFormValues, type GuidanceRequestInput, type SessionPlan } from '@shared/schemas/forms';
import { formsApi } from '@/api/forms';
import { FieldError } from '@/components/common/FieldError';
import { say } from '@/i18n/messages';
import { applyApiError } from '@/utils/forms';

export interface BookingRequest {
  mentor?: (typeof PREFERRED_MENTORS)[number];
  plan?: SessionPlan;
}

/** "Book your free consultation" dialog: saved as a guidance request and emailed to the admin. */
export function GuidanceConsultationModal({ request, onClose }: { request: BookingRequest; onClose: () => void }) {
  const { t } = useTranslation('spirituality');
  const { t: tc } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<GuidanceRequestFormValues, unknown, GuidanceRequestInput>({
    resolver: zodResolver(guidanceRequestSchema),
    defaultValues: { preferredMentor: request.mentor, plan: request.plan },
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      const { message } = await formsApi.guidanceRequest(values);
      setDone(say(message));
    } catch (err) {
      setError(applyApiError(err, setFieldError));
    }
  });

  return createPortal(
    <div
      className="modal d-block consultation-modal"
      style={{ background: 'rgba(30,27,46,0.55)' }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="consultation-title"
    >
      <div className="modal-dialog modal-dialog-centered">
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title" id="consultation-title">
              {t('dialog.title')}
            </h5>
            <button type="button" className="btn-close close-modal" aria-label={tc('close')} onClick={onClose}></button>
          </div>
          <div className="modal-body">
            {done ? (
              <div className="text-center py-3">
                <span className="icon-badge sage lg">
                  <i className="fas fa-check"></i>
                </span>
                <h3 className="h4">{t('dialog.received')}</h3>
                <p className="text-muted">{done}</p>
                <button type="button" className="btn btn-primary" onClick={onClose}>
                  {tc('close')}
                </button>
              </div>
            ) : (
              <form id="consultation-form" onSubmit={onSubmit} noValidate>
                {request.plan && (
                  <div className="alert alert-light py-2 small">
                    {t('dialog.plan')} <strong>{t(`dialog.plans.${request.plan}`)}</strong>
                  </div>
                )}
                {error && <div className="alert alert-danger">{error}</div>}
                <input type="text" tabIndex={-1} autoComplete="off" className="d-none" aria-hidden="true" {...register('website')} />
                <div className="mb-3">
                  <label className="form-label" htmlFor="gc-name">
                    {t('dialog.name')}
                  </label>
                  <input id="gc-name" type="text" className="form-control" autoComplete="name" {...register('name')} />
                  <FieldError message={errors.name?.message} />
                </div>
                <div className="mb-3">
                  <label className="form-label" htmlFor="gc-email">
                    {t('dialog.email')}
                  </label>
                  <input id="gc-email" type="email" className="form-control" autoComplete="email" {...register('email')} />
                  <FieldError message={errors.email?.message} />
                </div>
                <div className="mb-3">
                  <label className="form-label" htmlFor="gc-mentor">
                    {t('dialog.mentor')}
                  </label>
                  <select id="gc-mentor" className="form-select" {...register('preferredMentor')}>
                    <option value="">{t('dialog.selectMentor')}</option>
                    {PREFERRED_MENTORS.map((mentor) => (
                      <option key={mentor} value={mentor}>
                        {t(`dialog.mentors.${mentor}`)}
                      </option>
                    ))}
                  </select>
                  <FieldError message={errors.preferredMentor?.message} />
                </div>
                <div className="mb-4">
                  <label className="form-label" htmlFor="gc-goals">
                    {t('dialog.goals')} <span className="text-muted fw-normal">{t('dialog.optional')}</span>
                  </label>
                  <textarea id="gc-goals" className="form-control" rows={3} placeholder={t('dialog.goalsHint')} {...register('goals')}></textarea>
                </div>
                <button type="submit" className="btn btn-primary w-100" disabled={isSubmitting}>
                  {isSubmitting ? <i className="fas fa-spinner fa-spin"></i> : t('dialog.submit')}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

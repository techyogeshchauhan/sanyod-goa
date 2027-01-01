import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { PASSWORD_MIN_LENGTH } from '@shared/constants';
import { registerSchema, type RegisterInput } from '@shared/schemas/auth';
import { AuthShell } from '@/components/auth/AuthShell';
import { FieldError } from '@/components/common/FieldError';
import { Seo } from '@/components/common/Seo';
import { TermsNote } from '@/components/common/TermsNote';
import { say } from '@/i18n/messages';
import { useAuth } from '@/providers/AuthProvider';
import { applyApiError } from '@/utils/forms';
import { PasswordInput } from '@/components/common/PasswordInput';

/** User registration (register.php). Returns the same next step for existing and new email addresses. */
export default function RegisterPage() {
  const { t } = useTranslation('auth');
  const { register: registerUser } = useAuth();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);
  const [nextStep, setNextStep] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema) });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      setNextStep(await registerUser(values));
    } catch (err) {
      setError(applyApiError(err, setFieldError));
    }
  });

  return (
    <AuthShell
      cardClass="register-card"
      icon="fas fa-user-plus"
      title={t('register.title')}
      subtitle={t('register.subtitle')}
      footer={
        <>
          {t('register.have')}{' '}
          <Link to="/login" state={location.state} className="fw-600">
            {t('register.login')}
          </Link>
        </>
      }
    >
      <Seo title={t('register.docTitle')} />
      {error && <div className="alert alert-danger">{error}</div>}
      {nextStep ? (
        <div className="alert alert-success" role="status">
          <p className="mb-3">{say(nextStep)}</p>
          <div className="d-flex gap-2 flex-wrap">
            <Link to="/login" state={location.state} className="btn btn-primary">{t('register.signIn')}</Link>
            <Link to="/forgot-password" className="btn btn-light">{t('register.reset')}</Link>
          </div>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate>
        <div className="mb-3">
          <label htmlFor="name" className="form-label">
            {t('register.name')}
          </label>
          <input type="text" id="name" className="form-control" placeholder={t('register.nameHint')} autoComplete="name" {...register('name')} />
          <FieldError message={errors.name?.message} />
        </div>
        <div className="mb-3">
          <label htmlFor="email" className="form-label">
            {t('email')}
          </label>
          <input type="email" id="email" className="form-control" placeholder={t('emailHint')} autoComplete="email" {...register('email')} />
          <FieldError message={errors.email?.message} />
        </div>
        <div className="mb-2">
          <label htmlFor="password" className="form-label">
            {t('password')}
          </label>
          <PasswordInput
            id="password"
            placeholder={t('register.passwordHint', { count: PASSWORD_MIN_LENGTH })}
            autoComplete="new-password"
            {...register('password')}
          />
          <FieldError message={errors.password?.message} />
        </div>
        <button type="submit" className="btn btn-primary btn-lg w-100 mt-3" disabled={isSubmitting}>
          {isSubmitting ? <i className="fas fa-spinner fa-spin"></i> : t('register.submit')}
        </button>
        <TermsNote kind="account" />
        </form>
      )}
    </AuthShell>
  );
}

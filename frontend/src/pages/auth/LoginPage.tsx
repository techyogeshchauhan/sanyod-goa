import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { loginSchema, type LoginInput } from '@shared/schemas/auth';
import { AuthShell } from '@/components/auth/AuthShell';
import { FieldError } from '@/components/common/FieldError';
import { Seo } from '@/components/common/Seo';
import { useAuth } from '@/providers/AuthProvider';
import { redirectTarget } from '@/routes/guards';
import { applyApiError } from '@/utils/forms';
import { PasswordInput } from '@/components/common/PasswordInput';

/**
 * User login (login.php). Returns to the page that asked for a login. The link in the confirmation email
 * also opens this page (#confirm=…&email=…): logging in then confirms the address.
 */
export default function LoginPage() {
  const { t } = useTranslation('auth');
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);
  const [fromEmail] = useState(() => {
    const link = new URLSearchParams(location.hash.replace(/^#/, ''));
    return { token: link.get('confirm') ?? undefined, address: link.get('email') ?? '' };
  });
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: fromEmail.address } });

  // Keep the token out of the address bar and the browser history. The router's own path lacks the language (/en).
  useEffect(() => {
    if (fromEmail.token) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  }, [fromEmail.token]);

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      await login({ ...values, confirmToken: fromEmail.token });
      navigate(redirectTarget(location.state), { replace: true });
    } catch (err) {
      setError(applyApiError(err, setFieldError));
    }
  });

  return (
    <AuthShell
      cardClass="login-card"
      icon="fas fa-sign-in-alt"
      title={t('login.title')}
      subtitle={t('login.subtitle')}
      footer={
        <>
          {t('login.new')}{' '}
          <Link to="/register" state={location.state} className="fw-600">
            {t('login.create')}
          </Link>
          <div className="small mt-2">
            {t('login.admin')}{' '}
            <Link to="/admin/login" className="fw-600">
              <i className="fas fa-user-shield" aria-hidden="true"></i> {t('login.adminLink')}
            </Link>
          </div>
        </>
      }
    >
      <Seo title={t('login.docTitle')} />
      {error && <div className="alert alert-danger">{error}</div>}
      {fromEmail.token && !error && (
        <div className="alert alert-success" role="status">
          {t('login.confirm')}
        </div>
      )}
      <form autoComplete="on" onSubmit={onSubmit} noValidate>
        <div className="mb-3">
          <label htmlFor="email" className="form-label">
            {t('email')}
          </label>
          <input type="email" id="email" className="form-control" placeholder={t('emailHint')} autoComplete="email" {...register('email')} />
          <FieldError message={errors.email?.message} />
        </div>
        <div className="mb-2">
          <div className="d-flex justify-content-between align-items-baseline">
            <label htmlFor="password" className="form-label">
              {t('password')}
            </label>
            <Link to="/forgot-password" className="small fw-600">
              {t('login.forgot')}
            </Link>
          </div>
          <PasswordInput id="password" placeholder={t('login.passwordHint')} autoComplete="current-password" {...register('password')} />
          <FieldError message={errors.password?.message} />
        </div>
        <button type="submit" className="btn btn-primary btn-lg w-100 mt-3" disabled={isSubmitting}>
          {isSubmitting ? <i className="fas fa-spinner fa-spin"></i> : t('login.submit')}
        </button>
      </form>
    </AuthShell>
  );
}

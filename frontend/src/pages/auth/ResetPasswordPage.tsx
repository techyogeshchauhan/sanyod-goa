import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PASSWORD_MIN_LENGTH } from '@shared/constants';
import { authApi } from '@/api/auth';
import { ApiError } from '@/api/client';
import { AuthShell } from '@/components/auth/AuthShell';
import { Seo } from '@/components/common/Seo';
import { PasswordStrengthMeter } from '@/components/auth/PasswordStrengthMeter';
import { Spinner } from '@/components/ui';
import { say } from '@/i18n/messages';
import { useAuth } from '@/providers/AuthProvider';
import { PasswordInput } from '@/components/common/PasswordInput';

function Requirement({ met, label, metLabel }: { met: boolean; label: string; metLabel?: string }) {
  return (
    <li className={met ? 'met' : ''}>
      <i className={`fas ${met ? 'fa-check-circle' : 'fa-circle'} me-2`} style={met ? undefined : { fontSize: '0.5rem', verticalAlign: 'middle' }}></i>
      {met ? (metLabel ?? label) : label}
    </li>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoFocus,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <>
      <label htmlFor={id} className="form-label">
        {label}
      </label>
      <PasswordInput
        name={id}
        id={id}
        required
        minLength={PASSWORD_MIN_LENGTH}
        autoComplete="new-password"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </>
  );
}

/** Set a new password (reset_password.php). */
export default function ResetPasswordPage() {
  const { t } = useTranslation('auth');
  const location = useLocation();
  const [token] = useState(() => {
    return new URLSearchParams(location.hash.replace(/^#/, '')).get('token') ?? '';
  });
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    // The router's own path lacks the language (/en).
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  }, [token]);

  const validation = useQuery({
    queryKey: ['reset-token', token],
    queryFn: () => authApi.validateResetToken(token),
    enabled: token.length >= 20,
    retry: false,
  });

  const lengthOk = password.length >= PASSWORD_MIN_LENGTH;
  const matches = password.length > 0 && confirm.length > 0 && password === confirm;
  const canSubmit = lengthOk && password === confirm && !submitting;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const { user } = await authApi.resetPassword({ token, password, confirmPassword: confirm });
      setUser(user);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : say('Something went wrong. Please try again.'));
      setSubmitting(false);
    }
  }

  const missingParams = token.length < 20;
  const invalid = missingParams || (validation.isSuccess && !validation.data.valid) || validation.isError;

  return (
    <AuthShell cardClass="reset-card" icon="fas fa-user-shield" title={t('reset.title')}>
      <Seo title={t('reset.docTitle')} />
      {validation.isLoading && !missingParams ? (
        <Spinner />
      ) : invalid ? (
        <div>
          <div className="alert alert-danger">{missingParams ? t('reset.badLink') : t('reset.invalid')}</div>
          <h3 className="h4">{t('reset.invalidTitle')}</h3>
          <p className="text-muted">{t('reset.invalidText')}</p>
          <div className="d-grid gap-2">
            <Link to="/forgot-password" className="btn btn-primary">
              <i className="fas fa-redo"></i> {t('reset.request')}
            </Link>
            <Link to="/login" className="btn btn-light">
              {t('backToLogin')}
            </Link>
          </div>
        </div>
      ) : (
        <>
          <p className="text-muted mb-4">
            {t('reset.for')} <strong className="text-ink">{validation.data?.email}</strong>
          </p>
          {error && (
            <div className="alert alert-danger">
              {error}{' '}
              <Link to="/forgot-password" className="fw-600">
                {t('reset.newLink')}
              </Link>
            </div>
          )}
          <form autoComplete="off" id="resetForm" onSubmit={onSubmit} noValidate>
            <div className="mb-3">
              <PasswordField id="password" label={t('reset.new')} value={password} onChange={setPassword} autoFocus />
              <PasswordStrengthMeter password={password} />
            </div>
            <div className="mb-3">
              <PasswordField id="confirm_password" label={t('reset.confirm')} value={confirm} onChange={setConfirm} />
            </div>
            <ul className="requirement-list mb-4">
              <Requirement met={lengthOk} label={t('register.passwordHint', { count: PASSWORD_MIN_LENGTH })} />
              <Requirement met={matches} label={t('reset.mustMatch')} metLabel={t('reset.match')} />
            </ul>
            <button type="submit" className="btn btn-primary btn-lg w-100" id="resetBtn" disabled={!canSubmit}>
              <i className="fas fa-key"></i> {t('reset.submit')}
            </button>
          </form>
        </>
      )}
    </AuthShell>
  );
}

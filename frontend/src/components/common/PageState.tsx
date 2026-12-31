import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api/client';

/**
 * Shown while a page or the login state loads. As high as the window: otherwise the footer shows at the
 * top and jumps down when the page arrives.
 */
export function PageLoading() {
  const { t } = useTranslation();
  return (
    <div className="container py-5 text-center min-vh-100">
      <div className="spinner-border text-primary" role="status">
        <span className="visually-hidden">{t('loading')}</span>
      </div>
    </div>
  );
}

/** Error box for a failed page query. */
export function PageError({ error, fallback }: { error: unknown; fallback?: string }) {
  const { t } = useTranslation();
  const message = error instanceof ApiError ? error.message : (fallback ?? t('loadError'));
  return (
    <div className="container py-5">
      <div className="alert alert-danger">
        <i className="fas fa-exclamation-circle me-2"></i>
        {message}
      </div>
    </div>
  );
}

import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api/client';

/** Centered spinner used while a page's data loads. */
export function PageLoading() {
  const { t } = useTranslation();
  return (
    <div className="container py-5 text-center">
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

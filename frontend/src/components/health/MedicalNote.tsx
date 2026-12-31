import { useTranslation } from 'react-i18next';

/** On every health page: what we write is not medical advice. */
export function MedicalNote({ className = '' }: { className?: string }) {
  const { t } = useTranslation('health');
  return (
    <p className={`alert alert-light small mb-0 medical-note ${className}`} role="note">
      <i className="fas fa-info-circle me-2" aria-hidden="true"></i>
      {t('note')}
    </p>
  );
}

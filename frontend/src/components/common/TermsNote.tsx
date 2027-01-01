import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

/** "By … you agree to our terms", below the button of a form. The pages open in a new tab, so that the form stays filled in. */
export function TermsNote({ kind }: { kind: 'order' | 'booking' | 'account' }) {
  const { t } = useTranslation();
  const page = (to: string) => <Link to={to} target="_blank" />;
  return (
    <p className="text-links text-center text-muted small mt-2 mb-0">
      <Trans t={t} i18nKey={`agree.${kind}`} components={{ terms: page('/terms'), refunds: page('/refunds'), privacy: page('/privacy') }} />
    </p>
  );
}

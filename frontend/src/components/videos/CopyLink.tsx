import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BASENAME } from '@/i18n/lang';

/** Copies the video's address on this website, in the language of the page. */
export function CopyLink({ id }: { id: string }) {
  const { t } = useTranslation('videos');
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setDone(false), 2500);
    return () => window.clearTimeout(timer);
  }, [done]);
  useEffect(() => setDone(false), [id]);
  // Browsers have it only on secure addresses.
  if (!navigator.clipboard) return null;
  const copy = () => navigator.clipboard.writeText(`${window.location.origin}${BASENAME.replace(/\/$/, '')}/videos/${id}`).then(() => setDone(true), () => {});
  return (
    <span className="copy-link">
      <button type="button" onClick={copy}>
        <i className={done ? 'fas fa-check' : 'fas fa-link'} aria-hidden="true" /> {t(done ? 'copied' : 'copy')}
      </button>
      <span className="visually-hidden" role="status">
        {done && t('copied')}
      </span>
    </span>
  );
}

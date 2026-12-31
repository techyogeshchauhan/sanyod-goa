import { Helmet } from 'react-helmet-async';
import { useLocation } from 'react-router-dom';
import { LANGS } from '@shared/utils/i18n';
import { addressIn, DEFAULT_LANG } from '@/i18n/lang';

/** Tells search engines where this page is in each language, so people find it in theirs. */
export function LanguageLinks() {
  const { pathname } = useLocation();
  const url = (lang: (typeof LANGS)[number]) => window.location.origin + addressIn(lang, pathname);
  return (
    <Helmet>
      {LANGS.map((lang) => (
        <link key={lang} rel="alternate" hrefLang={lang} href={url(lang)} />
      ))}
      <link rel="alternate" hrefLang="x-default" href={url(DEFAULT_LANG)} />
    </Helmet>
  );
}

import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import type { Lang } from '@shared/utils/i18n';
import { addressIn, LANG, rememberLang } from '@/i18n/lang';

/** Written in their own language, so everyone finds theirs. */
const NAMES: { lang: Lang; name: string }[] = [
  { lang: 'hi', name: 'हिन्दी' },
  { lang: 'en', name: 'English' },
];

/** Opens the same page in the other language. Phones show only the language to switch to. */
export function LanguageSwitch() {
  const { t } = useTranslation('layout');
  const { pathname, search, hash } = useLocation();
  return (
    <div className="lang-switch" role="group" aria-label={t('language.label')}>
      {NAMES.map(({ lang, name }) =>
        lang === LANG ? (
          <span key={lang} className="active" lang={lang} aria-current="true">
            {name}
          </span>
        ) : (
          // A normal link: the page loads again in the other language.
          <a key={lang} href={addressIn(lang, pathname) + search + hash} lang={lang} hrefLang={lang} title={t('language.switchTo', { language: name })} onClick={() => rememberLang(lang)}>
            {name}
          </a>
        ),
      )}
    </div>
  );
}

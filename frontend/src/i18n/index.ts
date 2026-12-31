import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type en from './en';
import { LANG } from './lang';
import { setMessages } from './messages';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: typeof en;
  }
}

/** Loads the texts of the current language only. Call it before the first render. */
export async function initI18n() {
  let texts: typeof en;
  if (LANG === 'hi') {
    const hi = await import('./hi');
    texts = hi.default;
    setMessages(hi.messages);
  } else {
    texts = (await import('./en')).default;
  }
  await i18n.use(initReactI18next).init({
    lng: LANG,
    resources: { [LANG]: texts },
    defaultNS: 'common',
    interpolation: { escapeValue: false }, // React escapes
  });
}

export default i18n;

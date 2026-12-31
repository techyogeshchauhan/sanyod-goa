import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type en from './en';
import { LANG } from './lang';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: typeof en;
  }
}

/** Loads the texts of the current language only. Call it before the first render. */
export async function initI18n() {
  const { default: texts } = LANG === 'hi' ? await import('./hi') : await import('./en');
  await i18n.use(initReactI18next).init({
    lng: LANG,
    resources: { [LANG]: texts },
    defaultNS: 'common',
    interpolation: { escapeValue: false }, // React escapes
  });
}

export default i18n;

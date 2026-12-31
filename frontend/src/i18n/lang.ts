import { LANGS, type Lang } from '@shared/utils/i18n';

/**
 * Language of the plain addresses (/courses). The other language has its code in front (/hi/courses).
 * Set VITE_DEFAULT_LANG=hi when every page is translated: Hindi then moves to the plain addresses and
 * English to /en (docs/14 D-30). Links with either code work before and after the change.
 */
export const DEFAULT_LANG: Lang = import.meta.env.VITE_DEFAULT_LANG === 'hi' ? 'hi' : 'en';

const STORE_KEY = 'sanyod.lang';
const isLang = (v: unknown): v is Lang => LANGS.includes(v as Lang);

export interface Address {
  lang: Lang;
  /** Prefix for the router: "/" or "/hi". */
  basename: string;
  /** Path to put in the address bar, prefix included. */
  path: string;
  /** The visitor's choice to remember (an address with a language code is a choice). */
  remember?: Lang;
}

/** Works out the language of an address. `chosen` is the language the visitor picked earlier. */
export function resolveAddress(pathname: string, chosen: Lang | null, defaultLang: Lang = DEFAULT_LANG): Address {
  const code = pathname.split('/')[1];
  const prefixed = isLang(code) ? code : null;
  const rest = prefixed ? pathname.slice(prefixed.length + 1) || '/' : pathname;
  if (/^\/admin(\/|$)/.test(rest)) return { lang: 'en', basename: '/', path: rest };
  const lang = prefixed ?? chosen ?? defaultLang;
  return {
    lang,
    basename: lang === defaultLang ? '/' : `/${lang}`,
    path: addressIn(lang, rest, defaultLang),
    ...(prefixed ? { remember: prefixed } : {}),
  };
}

/** Address of a page (path without language code) in a language. */
export function addressIn(lang: Lang, path: string, defaultLang: Lang = DEFAULT_LANG): string {
  return lang === defaultLang ? path : `/${lang}${path === '/' ? '' : path}`;
}

function readChoice(): Lang | null {
  try {
    const v = window.localStorage.getItem(STORE_KEY);
    return isLang(v) ? v : null;
  } catch {
    return null; // storage switched off
  }
}

export function rememberLang(lang: Lang) {
  try {
    window.localStorage.setItem(STORE_KEY, lang);
  } catch {
    // The address still carries the language.
  }
}

const { pathname, search, hash } = window.location;
const address = resolveAddress(pathname, readChoice());
if (address.remember) rememberLang(address.remember);
// Before the router starts, so it only ever sees the final address.
if (address.path !== pathname) window.history.replaceState(window.history.state, '', address.path + search + hash);

/** Language of this page view. Switching loads the page again, so it never changes while the page is open. */
export const LANG = address.lang;
export const BASENAME = address.basename;
document.documentElement.lang = LANG;

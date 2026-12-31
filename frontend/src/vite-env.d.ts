/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  /** "en" puts English at the plain addresses instead of Hindi (see i18n/lang.ts). */
  readonly VITE_DEFAULT_LANG?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

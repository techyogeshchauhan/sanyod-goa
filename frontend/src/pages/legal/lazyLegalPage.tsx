import { lazy } from 'react';
import { LANG } from '@/i18n/lang';
import type { LegalDoc } from './LegalPage';

/** Long texts, so each is its own small file, loaded only when its page opens. */
const TEXTS = import.meta.glob<string>('./texts/*.md', { query: '?raw', import: 'default' });

export const lazyLegalPage = (doc: LegalDoc) =>
  lazy(async () => {
    const [{ LegalPage }, text] = await Promise.all([import('./LegalPage'), TEXTS[`./texts/${doc}.${LANG}.md`]!()]);
    return { default: () => <LegalPage doc={doc} text={text} /> };
  });

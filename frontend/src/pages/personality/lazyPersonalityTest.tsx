import { lazy } from 'react';
import { DOSHAS, GUNAS } from '@shared/constants';
import { LANG } from '@/i18n/lang';
import { nichePicture } from './pictures';
import type { PersonalityTexts } from './texts';

/** Long texts: only the language of the page is loaded, together with the page. */
const TEXTS = import.meta.glob<PersonalityTexts>('./texts/*.json', { import: 'default' });

/** The drawings at the top are the largest thing in view: they are fetched together with the code, not after it. */
function fetchTopPictures() {
  const test = new URLSearchParams(window.location.search).get('test');
  if (test === 'karma') return;
  for (const nature of test === 'emotions' ? GUNAS : DOSHAS) {
    const picture = new Image();
    picture.fetchPriority = 'high';
    picture.src = nichePicture(nature);
  }
}

export const LazyPersonalityTestPage = lazy(async () => {
  fetchTopPictures();
  const [{ PersonalityTestPage }, texts] = await Promise.all([import('./PersonalityTestPage'), TEXTS[`./texts/${LANG}.json`]!()]);
  return { default: () => <PersonalityTestPage texts={texts} /> };
});

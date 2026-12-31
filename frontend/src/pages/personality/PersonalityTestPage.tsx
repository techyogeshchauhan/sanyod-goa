import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Seo } from '@/components/common/Seo';
import { useBodyClass } from '@/hooks/useBodyClass';
import { LANG } from '@/i18n/lang';
import '@/styles/pages/personality-test.page.css';
import PersonalityTestContent from './PersonalityTestContent';
import { setupPersonalityTest } from './personalityTest.legacy';

/** Prakriti / Guna personality test (Personality_Test.php). Runs fully in the browser. */
export default function PersonalityTestPage() {
  const { t } = useTranslation('health');
  useBodyClass('page-personality-test');
  useEffect(() => {
    setupPersonalityTest(LANG === 'hi' ? 'hindi' : 'english');
  }, []);
  return (
    <>
      <Seo title={t('test.name')} description={t('test.lead')} />
      <PersonalityTestContent />
    </>
  );
}

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { Seo } from '@/components/common/Seo';
import { PageHero } from '@/components/ui';
import { useBodyClass } from '@/hooks/useBodyClass';
import '@/styles/pages/personality-test.page.css';
import { BirthStar } from './BirthStar';
import { NatureNiches } from './NaturePoster';
import { NatureQuiz, newQuiz, type QuizState } from './NatureQuiz';
import { QUIZZES, type QuizId } from './scoring';
import type { PersonalityTexts } from './texts';

const TESTS = [
  { id: 'physical', icon: 'fas fa-heartbeat' },
  { id: 'emotions', icon: 'fas fa-brain' },
  { id: 'karma', icon: 'fas fa-star-and-crescent' },
] as const;

/** The three tests. Each has its own address (?test=emotions); everything is worked out in the browser. */
export function PersonalityTestPage({ texts }: { texts: PersonalityTexts }) {
  const { t } = useTranslation('health');
  useBodyClass('page-personality-test');
  const [params] = useSearchParams();
  const test = TESTS.find((x) => x.id === params.get('test'))?.id ?? 'physical';
  // Kept here, so that the answers are still there after a look at another test.
  const [quizzes, setQuizzes] = useState<Record<QuizId, QuizState>>({ physical: newQuiz(), emotions: newQuiz() });

  return (
    <>
      <Seo title={t('test.name')} description={t('test.lead')} />
      <PageHero
        compact
        crumbs={[{ label: t('test.name') }]}
        deva="प्रकृति · गुण · कर्म"
        title={t('test.title')}
        lead={test === 'karma' ? t('test.star.lead') : texts[test].lead}
        art={test === 'karma' ? undefined : <NatureNiches key={test} natures={QUIZZES[test]} className="hero-niches" />}
      />
      <section className="section">
        <div className="container">
          <nav className="text-center mb-4" aria-label={t('test.choose')}>
            <div className="segmented test-tabs">
              {TESTS.map((x) => (
                <Link
                  key={x.id}
                  to={{ search: x.id === 'physical' ? '' : `?test=${x.id}` }}
                  preventScrollReset
                  className={x.id === test ? 'active' : ''}
                  aria-current={x.id === test ? 'page' : undefined}
                >
                  <i className={x.icon} aria-hidden="true"></i> {t(`test.${x.id}`)}
                </Link>
              ))}
            </div>
          </nav>
          {test === 'karma' ? (
            <BirthStar texts={texts.stars} />
          ) : (
            <NatureQuiz key={test} quiz={test} texts={texts} state={quizzes[test]} onChange={(change) => setQuizzes((all) => ({ ...all, [test]: change(all[test]) }))} />
          )}
        </div>
      </section>
    </>
  );
}

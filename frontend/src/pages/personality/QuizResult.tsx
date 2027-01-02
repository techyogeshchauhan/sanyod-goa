import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { Nature } from '@shared/types/course';
import { MedicalNote } from '@/components/health/MedicalNote';
import { NatureNiches } from './NaturePoster';
import { Recommendations } from './Recommendations';
import { score, type QuizId } from './scoring';
import type { PersonalityTexts, TextGroup } from './texts';

/** What the answers say: the nature, its share, advice for it, and the courses that fit. */
export function QuizResult({ quiz, texts, answers, onRestart }: { quiz: QuizId; texts: PersonalityTexts; answers: (Nature | null)[]; onRestart: () => void }) {
  const { t } = useTranslation('health');
  const { shares, top, key } = score(quiz, answers);
  const { results, mixed, balanced, balancedAdvice } = texts[quiz];
  const isBalanced = key === 'balanced';
  const name = results[key]!;
  const single = top.length === 1 ? texts.natures[top[0]!] : null;

  return (
    <>
      <section className="card-flat quiz-result" aria-labelledby="resultName">
        <NatureNiches natures={top} />
        <div>
          <p className="result-label">{t('test.yourResult')}</p>
          <h2 id="resultName" tabIndex={-1} data-focus>
            {name}
          </h2>
          <p>{single ? single.description : isBalanced ? balanced : mixed}</p>
          <ul className="shares" aria-label={t('test.sharesTitle')}>
            {shares.map((s) => (
              <li key={s.nature} className={`is-${s.nature}`}>
                <span className="share-name">{texts.natures[s.nature].name}</span>
                <span className="share-value">
                  {s.percent}% <small>{t('test.points', { points: s.points, total: answers.length })}</small>
                </span>
                <span className="share-bar" aria-hidden="true">
                  <span style={{ width: `${s.percent}%` }}></span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {isBalanced ? (
        <Advice title={t('test.adviceTitle')} groups={balancedAdvice} />
      ) : (
        top.map((n) => <Advice key={n} title={single ? t('test.adviceTitle') : t('test.adviceFor', { nature: texts.natures[n].name })} groups={texts.natures[n].advice} nature={n} />)
      )}
      {quiz === 'physical' && <MedicalNote className="mt-3" />}

      <Recommendations quiz={quiz} natures={top} result={name} isBalanced={isBalanced} />

      <div className="quiz-more">
        <p>{t('test.guidanceText')}</p>
        <div className="d-flex flex-wrap justify-content-center gap-2">
          <Link to="/spirituality/personal-guidance" className="btn btn-primary">
            {t('test.guidance')}
          </Link>
          <Link to={{ search: quiz === 'physical' ? '?test=emotions' : '' }} className="btn btn-light">
            {t(`test.tryNext.${quiz}`)}
          </Link>
          <button type="button" className="btn btn-light" onClick={onRestart}>
            <i className="fas fa-redo" aria-hidden="true"></i> {t('test.restart')}
          </button>
        </div>
      </div>
    </>
  );
}

function Advice({ title, groups, nature }: { title: string; groups: TextGroup[]; nature?: Nature }) {
  return (
    <section className={`advice${nature ? ` is-${nature}` : ''}`}>
      <h3>{title}</h3>
      <div>
        {groups.map((g) => (
          <div key={g.title} className="advice-group">
            <h4>{g.title}</h4>
            <ul>
              {g.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

import { useEffect, useRef, type FormEvent, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { Nature } from '@shared/types/course';
import { NaturePoster } from './NaturePoster';
import { QuizResult } from './QuizResult';
import { QUIZZES, type QuizId } from './scoring';
import type { PersonalityTexts } from './texts';

export interface QuizState {
  stage: 'intro' | 'questions' | 'result';
  at: number;
  /** The nature of the chosen option per question. */
  answers: (Nature | null)[];
}
export const newQuiz = (): QuizState => ({ stage: 'intro', at: 0, answers: [] });

/** After a tap the answer stays visible for a moment before the next question comes. */
const TAP_DELAY_MS = 350;

/** One test from the explanation over its questions to the result. */
export function NatureQuiz({ quiz, texts, state, onChange }: { quiz: QuizId; texts: PersonalityTexts; state: QuizState; onChange: (change: (s: QuizState) => QuizState) => void }) {
  const { t } = useTranslation('health');
  const { questions, poster } = texts[quiz];
  const { stage, at, answers } = state;
  const panel = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const begun = answers.some(Boolean);

  function go(change: (s: QuizState) => Partial<QuizState>) {
    moved.current = true;
    onChange((s) => ({ ...s, ...change(s) }));
  }
  const next = () => go((s) => (!s.answers[s.at] ? {} : s.at < questions.length - 1 ? { at: s.at + 1 } : { stage: 'result' }));
  const restart = () => go(() => ({ ...newQuiz(), stage: 'questions' }));

  // The new step takes the focus, and comes into view when the page was scrolled. Not after a change of the test.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    const box = panel.current!;
    box.querySelector<HTMLElement>('input:checked, [data-focus]')?.focus({ preventScroll: true });
    const { top } = box.getBoundingClientRect();
    if (stage !== 'questions' || top < 60 || top > window.innerHeight / 2) box.scrollIntoView({ block: 'start' });
  }, [stage, at]);

  if (stage === 'intro') {
    const start = (
      <button type="button" className="btn btn-primary btn-lg" onClick={() => go(() => ({ stage: 'questions' }))}>
        {begun ? t('test.resume', { n: at + 1 }) : t('test.start')}
      </button>
    );
    return (
      <div ref={panel} className="quiz-panel">
        <div className="poster-head">
          <div>
            <h2 tabIndex={-1} data-focus>
              {poster.title}
            </h2>
            <p>{poster.subtitle}</p>
          </div>
          <div className="poster-start">
            {start}
            <span>{t('test.length', { count: questions.length })}</span>
          </div>
        </div>
        <NaturePoster quiz={quiz} texts={texts} />
        <div className="text-center mt-4">{start}</div>
        <Private />
      </div>
    );
  }

  if (stage === 'result') {
    return (
      <div ref={panel} className="quiz-panel">
        <QuizResult quiz={quiz} texts={texts} answers={answers} onRestart={restart} />
        <Private />
      </div>
    );
  }

  return (
    <div ref={panel} className="quiz-panel container-narrow">
      <Question
        key={at}
        quiz={quiz}
        texts={texts}
        at={at}
        answer={answers[at] ?? null}
        onAnswer={(nature) => onChange((s) => ({ ...s, answers: Array.from(questions, (_, i) => (i === at ? nature : (s.answers[i] ?? null))) }))}
        onNext={next}
        onBack={() => go((s) => ({ at: s.at - 1 }))}
      />
      <div className="d-flex flex-wrap justify-content-center gap-2 mt-3">
        <button type="button" className="btn btn-sm btn-link" onClick={() => go(() => ({ stage: 'intro' }))}>
          {t('test.explain')}
        </button>
        {begun && (
          <button type="button" className="btn btn-sm btn-link" onClick={restart}>
            {t('test.restart')}
          </button>
        )}
      </div>
      <Private />
    </div>
  );
}

function Private() {
  const { t } = useTranslation('health');
  return (
    <p className="small text-muted text-center mt-4 mb-0">
      <i className="fas fa-info-circle me-1" aria-hidden="true"></i>
      {t('test.private')}
    </p>
  );
}

function Question({
  quiz,
  texts,
  at,
  answer,
  onAnswer,
  onNext,
  onBack,
}: {
  quiz: QuizId;
  texts: PersonalityTexts;
  at: number;
  answer: Nature | null;
  onAnswer: (nature: Nature) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const { t } = useTranslation('health');
  const { name, questions } = texts[quiz];
  const { question, options } = questions[at]!;
  const isLast = at === questions.length - 1;
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  /**
   * A tap or click on an answer also leads to the next question. The keyboard only moves the choice (every
   * arrow key would otherwise jump on); there the Enter key or "Next" goes on.
   */
  function tap(e: MouseEvent) {
    if ((e.target as Element).tagName === 'INPUT' || isLast) return; // the browser repeats the click on the input
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(onNext, TAP_DELAY_MS);
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (answer) onNext();
  }

  return (
    <form className="card-flat question-card" onSubmit={submit}>
      <div className="question-head">
        <span>{name}</span>
        <span className="question-counter">{t('test.question', { n: at + 1, total: questions.length })}</span>
      </div>
      <div className="quiz-progress" aria-hidden="true">
        <span style={{ width: `${((at + 1) / questions.length) * 100}%` }}></span>
      </div>
      <fieldset>
        <legend>{question}</legend>
        {options.map((text, i) => {
          const nature = QUIZZES[quiz][i]!;
          return (
            <label key={nature} className="option-item" onClick={tap}>
              <input type="radio" name="answer" value={nature} checked={answer === nature} onChange={() => onAnswer(nature)} data-focus={!answer && i === 0 ? '' : undefined} />
              <span>{text}</span>
            </label>
          );
        })}
      </fieldset>
      <div className="question-nav">
        <button type="button" className="btn btn-light" disabled={at === 0} onClick={onBack}>
          <i className="fas fa-arrow-left" aria-hidden="true"></i> {t('test.back')}
        </button>
        <button type="submit" className="btn btn-primary" disabled={!answer}>
          {isLast ? t('test.finish') : t('test.next')} <i className={`fas fa-${isLast ? 'check' : 'arrow-right'}`} aria-hidden="true"></i>
        </button>
      </div>
    </form>
  );
}

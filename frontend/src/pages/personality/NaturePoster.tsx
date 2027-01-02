import type { Nature } from '@shared/types/course';
import { cardPicture, isDosha, nichePicture } from './pictures';
import { QUIZZES, type QuizId } from './scoring';
import type { NatureTexts, PersonalityTexts } from './texts';

// The client's two posters: their drawings as pictures, their words as text (so they exist in both languages,
// can be read aloud and fit a phone).

/** One drawing in a temple niche. Without words: the name always stands beside it. */
function NatureNiche({ nature }: { nature: Nature }) {
  return (
    <span className={`niche is-${nature}`}>
      <img src={nichePicture(nature)} width={isDosha(nature) ? 258 : 386} height={isDosha(nature) ? 296 : 223} alt="" />
    </span>
  );
}

/** One to three natures side by side, for the top of the page and the result. */
export function NatureNiches({ natures, className = '' }: { natures: readonly Nature[]; className?: string }) {
  return (
    <div className={`niches ${className}`.trim()} aria-hidden="true">
      {natures.map((n) => (
        <NatureNiche key={n} nature={n} />
      ))}
    </div>
  );
}

function NatureCard({ nature, texts }: { nature: Nature; texts: NatureTexts }) {
  return (
    <article className={`nature-card is-${nature}`}>
      <img src={cardPicture(nature)} width={isDosha(nature) ? 404 : 386} height={isDosha(nature) ? 298 : 223} alt="" loading="lazy" />
      <h3>
        {texts.title}
        <small>{texts.essence}</small>
      </h3>
      <dl>
        {texts.rows.map((row) => (
          <div key={row.title}>
            <dt>{row.title}</dt>
            {row.items.map((item) => (
              <dd key={item}>{item}</dd>
            ))}
          </div>
        ))}
      </dl>
    </article>
  );
}

/** What the three natures of a test mean. */
export function NaturePoster({ quiz, texts }: { quiz: QuizId; texts: PersonalityTexts }) {
  return (
    <>
      <div className={`nature-poster for-${quiz}`}>
        {QUIZZES[quiz].map((n) => (
          <NatureCard key={n} nature={n} texts={texts.natures[n]} />
        ))}
      </div>
      <p className="nature-motto">{texts[quiz].poster.motto}</p>
    </>
  );
}

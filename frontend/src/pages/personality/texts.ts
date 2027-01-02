import type { Nature } from '@shared/types/course';
import type { QuizId } from './scoring';
import type { Planet } from './moon';

// Texts of the personality test, one file per language (texts/hi.json, texts/en.json). Questions, results and
// advice are those of the old site, word for word; the posters are the client's (docs/14 D-49).

export interface TextGroup {
  title: string;
  items: string[];
}

export interface QuizTexts {
  name: string;
  lead: string;
  poster: { title: string; subtitle: string; motto: string };
  /** By result: "vata", "vata-pitta", "balanced" … */
  results: Record<string, string>;
  /** Two natures share the first place. */
  mixed: string;
  /** All three are equal. */
  balanced: string;
  balancedAdvice: TextGroup[];
  /** The options stand in the order of QUIZZES: Vata, Pitta, Kapha or Sattva, Rajas, Tamas. */
  questions: { question: string; options: string[] }[];
}

export interface NatureTexts {
  name: string;
  /** Poster: heading, the line below it and its parts. */
  title: string;
  essence: string;
  rows: TextGroup[];
  /** Result. */
  description: string;
  advice: TextGroup[];
}

export interface PersonalityTexts extends Record<QuizId, QuizTexts> {
  natures: Record<Nature, NatureTexts>;
  stars: { rashis: string[]; nakshatras: string[]; lords: Record<Planet, string> };
}

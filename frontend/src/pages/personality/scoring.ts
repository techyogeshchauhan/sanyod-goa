import { DOSHAS, GUNAS } from '@shared/constants';
import type { Nature, RecommendedCourse } from '@shared/types/course';

/** The two tests with questions, and the natures they find out. Answer 1, 2, 3 of a question stands for them in this order. */
export const QUIZZES = { physical: DOSHAS, emotions: GUNAS } as const satisfies Record<string, readonly Nature[]>;
export type QuizId = keyof typeof QUIZZES;

export interface Score {
  shares: { nature: Nature; points: number; percent: number }[];
  /** The natures with most answers: one, two when they are equal, or all three. */
  top: Nature[];
  /** Name of the result in the texts: "vata", "vata-pitta", "balanced". */
  key: string;
}

/** Counts the answers (the chosen nature per question). Each answer is one point for its nature. */
export function score(quiz: QuizId, answers: readonly (Nature | null)[]): Score {
  const natures: readonly Nature[] = QUIZZES[quiz];
  const given = answers.filter((a) => a !== null);
  const shares = natures.map((nature) => {
    const points = given.filter((a) => a === nature).length;
    return { nature, points, percent: given.length ? Math.round((points / given.length) * 100) : 0 };
  });
  const most = Math.max(...shares.map((s) => s.points));
  const top = shares.filter((s) => s.points === most).map((s) => s.nature);
  return { shares, top, key: top.length === natures.length ? 'balanced' : top.join('-') };
}

/**
 * Courses that fit a result, the one with most matching lessons first. They are chosen in the admin panel
 * ("Recommended for"). A balanced result gets the courses without single lessons: no nature stands out.
 */
export function matching(all: RecommendedCourse[], natures: readonly Nature[], isBalanced: boolean): Pick<RecommendedCourse, 'course' | 'lessons'>[] {
  const fits = (x: { recommendedFor: Nature[] }) => x.recommendedFor.some((n) => natures.includes(n));
  return all
    .map((r) => ({ course: r.course, chosen: fits(r), lessons: r.lessons.filter(fits) }))
    .filter((r) => r.chosen || r.lessons.length > 0)
    .sort((a, b) => b.lessons.length - a.lessons.length)
    .map(({ course, lessons }) => ({ course, lessons: isBalanced ? [] : lessons }));
}

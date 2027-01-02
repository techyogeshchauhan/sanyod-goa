import type { COURSE_TYPES, LESSON_KINDS, NATURES } from '../constants';
import type { Translated } from '../utils/i18n';

export type CourseType = (typeof COURSE_TYPES)[number];
export type LessonKind = (typeof LESSON_KINDS)[number];

/** A result of the personality test. */
export type Nature = (typeof NATURES)[number];

/** Public course card/detail data (money in paise). */
export interface CourseSummary extends Translated {
  id: string;
  legacyId: number | null;
  slug: string;
  title: string;
  description: string;
  image: string;
  price: number;
  discountPercent: number;
  /** floor(price / (1 - discount/100)), as shown struck-through on the live site. */
  originalPrice: number;
  type: CourseType;
  /** Published lessons of every kind. 0 = nothing to sell yet. */
  videoCount: number;
  level: string;
  hasCertificate: boolean;
}

/** A course the personality test can suggest, with the titles of its lessons that are suggested too. */
export interface RecommendedCourse {
  course: CourseSummary;
  recommendedFor: Nature[];
  lessons: (Translated & { id: string; kind: LessonKind; title: string; durationSec: number | null; isFree: boolean; recommendedFor: Nature[] })[];
}

export interface HomeCourses {
  newArrivals: CourseSummary[];
  popular: CourseSummary[];
}

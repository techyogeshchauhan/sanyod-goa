// Teachings: Darshan and Health topics and their articles.
import type { ARTICLE_KINDS, TOPIC_KINDS, TOPIC_SECTIONS } from '../constants';
import type { Translated } from '../utils/i18n';
import type { DoctorSummary, EventSummary } from './catalog';
import type { CourseSummary, LessonKind } from './course';

export type TopicSection = (typeof TOPIC_SECTIONS)[number];
export type TopicKind = (typeof TOPIC_KINDS)[number];
export type ArticleKind = (typeof ARTICLE_KINDS)[number];

export interface TopicRef extends Translated {
  slug: string;
  title: string;
}

/** A topic with its part of the site, for links from other pages. */
export interface TopicLink extends TopicRef {
  section: TopicSection;
}

export interface TopicSummary extends TopicRef {
  id: string;
  kind: TopicKind;
  summary: string;
  icon: string;
  image: string | null;
  /** Topic this one belongs to; null = top level. */
  parentSlug: string | null;
  articleCount: number;
}

export interface ArticleSummary extends Translated {
  id: string;
  slug: string;
  kind: ArticleKind;
  title: string;
  summary: string;
  image: string | null;
}

/** A course lesson that explains the topic. The lesson itself stays on the course page. */
export interface TopicLesson extends Translated {
  id: string;
  kind: LessonKind;
  title: string;
  durationSec: number | null;
  isFree: boolean;
  course: TopicRef;
}

export interface TopicDetail {
  topic: TopicSummary & { body: string };
  parent: TopicRef | null;
  children: TopicSummary[];
  articles: ArticleSummary[];
  lessons: TopicLesson[];
  courses: CourseSummary[];
  /** Programmes that can still be booked. */
  events: EventSummary[];
  doctors: DoctorSummary[];
}

export interface ArticleDetail {
  article: ArticleSummary & { body: string; youtubeId: string | null; audio: string | null };
  topic: TopicRef;
  previous: TopicRef | null;
  next: TopicRef | null;
}

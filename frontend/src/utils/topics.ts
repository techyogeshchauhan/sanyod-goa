import type { ArticleKind, TopicKind, TopicSection } from '@shared/types/content';

const TOPIC_ICON: Record<TopicKind, string> = { topic: 'fas fa-om', series: 'fas fa-book-open', teacher: 'fas fa-praying-hands' };
export const topicIcon = (t: { icon: string; kind: TopicKind }) => t.icon || TOPIC_ICON[t.kind];

export const ARTICLE_ICON: Record<ArticleKind, string> = { article: 'fas fa-file-alt', video: 'fas fa-play-circle', audio: 'fas fa-headphones' };

/** Address of a topic or of an article under it. */
export const topicPath = (section: TopicSection, topic: string, article?: string) => `/${section}/${topic}${article ? `/${article}` : ''}`;

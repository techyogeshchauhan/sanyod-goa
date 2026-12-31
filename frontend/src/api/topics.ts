import type { ArticleDetail, TopicDetail, TopicSection, TopicSummary } from '@shared/types/content';
import { api, unwrap } from './client';

const path = (...parts: string[]) => `/topics/${parts.map(encodeURIComponent).join('/')}`;

export const topicsApi = {
  list: (section: TopicSection) => unwrap<TopicSummary[]>(api.get(path(section))),
  get: (section: TopicSection, topic: string) => unwrap<TopicDetail>(api.get(path(section, topic))),
  article: (section: TopicSection, topic: string, article: string) => unwrap<ArticleDetail>(api.get(path(section, topic, article))),
};

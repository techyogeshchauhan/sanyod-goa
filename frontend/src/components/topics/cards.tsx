import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { ArticleSummary, TopicSection, TopicSummary } from '@shared/types/content';
import { FitImage, toneClass, TONES } from '@/components/ui';
import { ARTICLE_ICON, topicIcon, topicPath } from '@/utils/topics';

/** Grid of topics: a picture or an icon, the title and the summary. The whole card is the link. */
export function TopicGrid({ section, topics }: { section: TopicSection; topics: TopicSummary[] }) {
  const { t } = useTranslation('topics');
  const wide = topics.length % 4 === 0 ? 3 : topics.length === 2 ? 6 : 4;
  return (
    <div className="row g-3 g-md-4 list-compact">
      {topics.map((topic, i) => (
        <div className={`col-sm-6 col-lg-${wide}`} key={topic.id}>
          <Link to={topicPath(section, topic.slug)} className="card-soft hover reveal topic-card">
            {topic.image ? (
              <span className="topic-thumb">
                <FitImage src={topic.image} loading="lazy" />
              </span>
            ) : (
              <span className={`icon-badge${toneClass(TONES[i % TONES.length])}`}>
                <i className={topicIcon(topic)}></i>
              </span>
            )}
            <h3 className="h4">{topic.title}</h3>
            {topic.summary && <p className="text-muted">{topic.summary}</p>}
            {(topic.kind !== 'topic' || topic.articleCount > 0) && (
              <span className="small text-saffron fw-600">
                {[topic.kind !== 'topic' && t(`kind.${topic.kind}`), topic.articleCount > 0 && t('teachings', { count: topic.articleCount })].filter(Boolean).join(' · ')}
              </span>
            )}
          </Link>
        </div>
      ))}
    </div>
  );
}

export function ArticleGrid({ section, topic, articles }: { section: TopicSection; topic: string; articles: ArticleSummary[] }) {
  const { t } = useTranslation('topics');
  return (
    <div className="row g-3 g-md-4">
      {articles.map((a) => (
        <div className="col-md-6 col-lg-4" key={a.id}>
          <Link to={topicPath(section, topic, a.slug)} className="card-soft card-media hover reveal">
            {a.image && (
              <span className="media d-block">
                <FitImage src={a.image} loading="lazy" />
              </span>
            )}
            <span className="body">
              <span className="chip muted align-self-start mb-2">
                <i className={ARTICLE_ICON[a.kind]}></i> {t(`articleKind.${a.kind}`)}
              </span>
              <h3 className="h4">{a.title}</h3>
              {a.summary && <p className="text-muted small mb-0">{a.summary}</p>}
            </span>
          </Link>
        </div>
      ))}
    </div>
  );
}

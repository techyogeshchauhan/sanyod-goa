import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import type { TopicRef, TopicSection } from '@shared/types/content';
import { ApiError } from '@/api/client';
import { topicsApi } from '@/api/topics';
import { PageError } from '@/components/common/PageState';
import { RichText } from '@/components/common/RichText';
import { Seo } from '@/components/common/Seo';
import { MedicalNote } from '@/components/health/MedicalNote';
import { YouTubeFacade } from '@/components/common/YouTubeFacade';
import { FitImage, PageHero, Section, Spinner } from '@/components/ui';
import NotFoundPage from '@/pages/NotFoundPage';
import { topicPath } from '@/utils/topics';

/** One teaching: a text, a video or a recording. */
export default function ArticlePage({ section }: { section: TopicSection }) {
  const { t } = useTranslation('topics');
  const { topic: topicSlug = '', article: slug = '' } = useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ['article', section, topicSlug, slug],
    queryFn: () => topicsApi.article(section, topicSlug, slug),
  });

  if (isLoading) return <Spinner page />;
  if (error instanceof ApiError && error.status === 404) return <NotFoundPage />;
  if (error || !data) return <PageError error={error} />;
  const { article, topic, previous, next } = data;

  return (
    <>
      <Seo title={article.title} description={article.summary} />
      <PageHero
        compact
        crumbs={[{ label: t(`${section}.title`), to: `/${section}` }, { label: topic.title, to: topicPath(section, topic.slug) }, { label: article.title }]}
        eyebrow={t(`articleKind.${article.kind}`)}
        title={article.title}
        lead={article.summary}
      />
      <Section>
        <article className="container-narrow" key={article.id}>
          {article.youtubeId ? (
            <div className="ratio ratio-16x9 rounded-xl overflow-hidden mb-4">
              <YouTubeFacade id={article.youtubeId} title={article.title} />
            </div>
          ) : (
            article.image && (
              <div className="split-media topic-image">
                <FitImage src={article.image} />
              </div>
            )
          )}
          {article.audio && <audio className="w-100 mb-4" controls preload="metadata" src={article.audio} aria-label={`${t('listen')}: ${article.title}`}></audio>}
          {article.body && (
            <div className="prose">
              <RichText text={article.body} />
            </div>
          )}
          {section === 'health' && <MedicalNote className="mt-4" />}
          <nav className="row g-3 mt-4" aria-label={topic.title}>
            {previous && <Neighbour label={t('previous')} icon="fas fa-arrow-left" to={topicPath(section, topic.slug, previous.slug)} item={previous} />}
            {next && <Neighbour label={t('next')} icon="fas fa-arrow-right" to={topicPath(section, topic.slug, next.slug)} item={next} />}
          </nav>
          <div className="text-center mt-4">
            <Link to={topicPath(section, topic.slug)} className="btn btn-light">
              {t('allIn', { title: topic.title })}
            </Link>
          </div>
        </article>
      </Section>
    </>
  );
}

function Neighbour({ label, icon, to, item }: { label: string; icon: string; to: string; item: TopicRef }) {
  return (
    <div className="col-sm-6">
      <Link to={to} className="card-soft hover">
        <span className="small text-muted">
          <i className={`${icon} me-1`}></i> {label}
        </span>
        <span className="d-block fw-600 text-ink">{item.title}</span>
      </Link>
    </div>
  );
}

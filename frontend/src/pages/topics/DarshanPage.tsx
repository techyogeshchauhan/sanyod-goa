import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { PageError } from '@/components/common/PageState';
import { Seo } from '@/components/common/Seo';
import { TopicGrid } from '@/components/topics/cards';
import { EmptyState, PageHero, Section, Spinner } from '@/components/ui';
import { useDarshanTopics } from '@/hooks/useDarshanTopics';
import { topicPath } from '@/utils/topics';

/** Darshan: every published topic. A topic with sub-topics gets its own section. */
export default function DarshanPage() {
  const { t } = useTranslation('topics');
  const { data: topics, isLoading, error } = useDarshanTopics();
  const top = topics?.filter((x) => !x.parentSlug) ?? [];
  const childrenOf = (slug: string) => topics?.filter((x) => x.parentSlug === slug) ?? [];
  const single = top.filter((x) => !childrenOf(x.slug).length);
  const groups = top.filter((x) => childrenOf(x.slug).length);

  return (
    <>
      <Seo title={t('darshan.title')} description={t('darshan.lead')} />
      <PageHero center crumbs={[{ label: t('darshan.title') }]} deva={t('darshan.deva')} title={t('darshan.title')} lead={t('darshan.lead')} />
      {isLoading && <Spinner />}
      {error && !topics && <PageError error={error} />}
      {topics?.length === 0 && (
        <Section>
          <EmptyState icon="fas fa-om" title={t('darshan.soonTitle')} text={t('darshan.soonText')} />
        </Section>
      )}
      {single.length > 0 && (
        <Section>
          <TopicGrid section="darshan" topics={single} />
        </Section>
      )}
      {groups.map((g, i) => (
        <Section key={g.id} id={g.slug} title={g.title} lead={g.summary} tone={i % 2 === (single.length ? 0 : 1) ? 'white' : undefined}>
          <TopicGrid section="darshan" topics={childrenOf(g.slug)} />
          <div className="text-center mt-4">
            <Link to={topicPath('darshan', g.slug)} className="btn btn-light">
              {t('readMore')}
              <span className="visually-hidden">: {g.title}</span> <i className="fas fa-arrow-right"></i>
            </Link>
          </div>
        </Section>
      ))}
    </>
  );
}

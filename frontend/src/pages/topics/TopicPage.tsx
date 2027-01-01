import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import type { TopicLesson, TopicSection } from '@shared/types/content';
import { ApiError } from '@/api/client';
import { topicsApi } from '@/api/topics';
import { PageError } from '@/components/common/PageState';
import { RichText } from '@/components/common/RichText';
import { Seo } from '@/components/common/Seo';
import { CourseCard } from '@/components/courses/CourseCard';
import { LESSON_ICON } from '@/components/courses/LessonList';
import { DoctorGrid } from '@/components/health/DoctorCard';
import { MedicalNote } from '@/components/health/MedicalNote';
import { EventGrid } from '@/components/programs/EventCard';
import { ArticleGrid, TopicGrid } from '@/components/topics/cards';
import { EmptyState, FitImage, PageHero, Section, Spinner } from '@/components/ui';
import NotFoundPage from '@/pages/NotFoundPage';
import { duration } from '@/utils/format';
import { topicPath } from '@/utils/topics';

/** One Darshan or Health topic: its text, sub-topics, teachings, and the programmes, courses and doctors for it. */
export default function TopicPage({ section }: { section: TopicSection }) {
  const { t } = useTranslation(['topics', 'health']);
  const { topic: slug = '' } = useParams();
  const { data, isLoading, error } = useQuery({ queryKey: ['topic', section, slug], queryFn: () => topicsApi.get(section, slug) });
  const { data: all } = useQuery({ queryKey: ['topics', section], queryFn: () => topicsApi.list(section) });

  if (isLoading) return <Spinner page />;
  if (error instanceof ApiError && error.status === 404) return <NotFoundPage />;
  if (error || !data) return <PageError error={error} />;
  const { topic, parent, children, articles, lessons, courses, events, doctors } = data;
  const siblings = parent ? (all ?? []).filter((x) => x.parentSlug === parent.slug && x.slug !== slug) : [];
  const isEmpty = !topic.body && !children.length && !articles.length && !lessons.length && !courses.length && !events.length && !doctors.length;

  return (
    <>
      <Seo title={topic.title} description={topic.summary} />
      <PageHero
        crumbs={[{ label: t(`${section}.title`), to: `/${section}` }, ...(parent ? [{ label: parent.title, to: topicPath(section, parent.slug) }] : []), { label: topic.title }]}
        eyebrow={topic.kind === 'topic' ? undefined : t(`kind.${topic.kind}`)}
        title={topic.title}
        lead={topic.summary}
      />
      {(topic.body || topic.image) && (
        <Section>
          <div className="container-narrow">
            {topic.image && (
              <div className={`split-media topic-image${topic.kind === 'teacher' ? ' portrait' : ''}`}>
                <FitImage src={topic.image} alt={topic.kind === 'teacher' ? topic.title : ''} />
              </div>
            )}
            <div className="prose">
              <RichText text={topic.body} />
            </div>
          </div>
        </Section>
      )}
      {isEmpty && (
        <Section>
          <EmptyState icon="fas fa-seedling" title={t('emptyTitle')} text={t('emptyText')}>
            <Link to={`/${section}`} className="btn btn-primary">
              {t(`${section}.title`)}
            </Link>
          </EmptyState>
        </Section>
      )}
      {children.length > 0 && (
        <Section title={t('subtopics')} tone="white">
          <TopicGrid section={section} topics={children} />
        </Section>
      )}
      {articles.length > 0 && (
        <Section title={t('teachingsTitle')} tone="white">
          <ArticleGrid section={section} topic={slug} articles={articles} />
        </Section>
      )}
      {events.length > 0 && (
        <Section title={t('programmesTitle')}>
          <EventGrid events={events} />
        </Section>
      )}
      {lessons.length > 0 && (
        <Section title={t('lessonsTitle')} lead={t('lessonsLead')}>
          <div className="card-flat container-narrow">
            {lessons.map((l) => (
              <LessonRow key={l.id} lesson={l} />
            ))}
          </div>
        </Section>
      )}
      {courses.length > 0 && (
        <Section title={t('coursesTitle')} lead={t('coursesLead')} tone="white">
          <div className="row g-4 justify-content-center">
            {courses.map((c) => (
              <div className="col-md-6 col-lg-4" key={c.id}>
                <CourseCard course={c}>
                  <Link to={`/courses/${c.slug}`} className="btn btn-primary btn-sm">
                    {t('viewCourse')}
                  </Link>
                </CourseCard>
              </div>
            ))}
          </div>
        </Section>
      )}
      {doctors.length > 0 && (
        <Section title={t('health:topicDoctorsTitle')}>
          <DoctorGrid doctors={doctors} />
        </Section>
      )}
      {siblings.length > 0 && parent && (
        <Section title={t('more', { title: parent.title })} size="sm">
          <div className="d-flex flex-wrap justify-content-center gap-2">
            {siblings.map((s) => (
              <Link key={s.id} to={topicPath(section, s.slug)} className="btn btn-light btn-sm">
                {s.title}
              </Link>
            ))}
          </div>
        </Section>
      )}
      {section === 'health' && (
        <div className="container pb-5">
          <MedicalNote />
        </div>
      )}
    </>
  );
}

function LessonRow({ lesson }: { lesson: TopicLesson }) {
  const { t } = useTranslation('topics');
  return (
    <Link to={`/courses/${lesson.course.slug}`} className="video-row">
      <span className="num">
        <i className={LESSON_ICON[lesson.kind]}></i>
      </span>
      <span className="title">
        {lesson.title}
        <span className="d-block small text-muted fw-normal">{lesson.course.title}</span>
      </span>
      <span className="small text-muted d-none d-sm-inline">{duration(lesson.durationSec)}</span>
      {lesson.isFree && <span className="chip sage">{t('free')}</span>}
      <i className="fas fa-arrow-right text-muted" aria-label={t('openCourse')}></i>
    </Link>
  );
}

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DOCTOR_CATEGORIES } from '@shared/constants';
import type { DoctorCategory } from '@shared/types/catalog';
import { eventsApi, healthApi } from '@/api/catalog';
import { Seo } from '@/components/common/Seo';
import { DoctorGrid } from '@/components/health/DoctorCard';
import { MedicalNote } from '@/components/health/MedicalNote';
import { EventGrid } from '@/components/programs/EventCard';
import { TopicGrid } from '@/components/topics/cards';
import { EmptyState, PageHero, Section, Spinner } from '@/components/ui';
import { useTopics } from '@/hooks/useTopics';

const ICON: Record<DoctorCategory, string> = { physical: 'fas fa-heartbeat', mental: 'fas fa-brain', chronical: 'fas fa-user-injured' };

/** Health (health.php): health topics, their programmes, and doctors to consult. */
export default function HealthPage() {
  const { t } = useTranslation('health');
  const [active, setActive] = useState<DoctorCategory>('physical');
  const { data: doctors, isLoading: doctorsLoading } = useQuery({ queryKey: ['doctors'], queryFn: healthApi.doctors });
  const { data: topics, isLoading: topicsLoading } = useTopics('health');
  const { data: events, isLoading: eventsLoading } = useQuery({ queryKey: ['events'], queryFn: eventsApi.list });
  // The sections appear together: one that arrives later would push down what the visitor is reading.
  const isLoading = doctorsLoading || topicsLoading || eventsLoading;
  const list = doctors?.filter((d) => d.categories.some((c) => c.category === active)) ?? [];
  const main = topics?.filter((x) => !x.parentSlug) ?? [];
  const topicIds = new Set(topics?.map((x) => x.id));
  const programmes = events?.filter((e) => e.topicIds.some((id) => topicIds.has(id))) ?? [];

  return (
    <>
      <Seo title={t('title')} description={t('lead')} />
      <PageHero
        crumbs={[{ label: t('title') }]}
        eyebrow={t('title')}
        title={t('heroTitle')}
        lead={t('lead')}
        actions={
          (main.length > 0 || topicsLoading) && (
            <a href="#doctors" className="btn btn-primary">
              <i className="fas fa-user-md"></i> {t('consult')}
            </a>
          )
        }
      />
      {isLoading && <Spinner page />}
      {!isLoading && main.length > 0 && (
        <Section title={t('topicsTitle')} lead={t('topicsLead')}>
          <TopicGrid section="health" topics={main} />
        </Section>
      )}
      {!isLoading && programmes.length > 0 && (
        <Section title={t('programmesTitle')} lead={t('programmesLead')} tone="white">
          <EventGrid events={programmes} />
        </Section>
      )}
      <Section id="doctors" title={t('doctorsTitle')} lead={t('doctorsLead')}>
        <div className="segmented mb-4" role="tablist" aria-label={t('categories')}>
          {DOCTOR_CATEGORIES.map((c) => (
            <button key={c} type="button" role="tab" aria-selected={active === c} className={`category-tab${active === c ? ' active' : ''}`} onClick={() => setActive(c)}>
              <i className={ICON[c]}></i> {t(`${c}.label`)}
            </button>
          ))}
        </div>
        <h3 className="h4 mb-4">{t(`${active}.title`)}</h3>
        {doctorsLoading && <Spinner />}
        {doctors && list.length === 0 && <EmptyState icon="fas fa-user-md" title={t('noneTitle')} text={t('noneText')} />}
        <DoctorGrid doctors={list} category={active} />
        <MedicalNote className="mt-5" />
      </Section>
    </>
  );
}

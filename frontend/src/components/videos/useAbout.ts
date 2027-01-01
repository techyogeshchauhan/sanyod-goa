import { useTranslation } from 'react-i18next';
import type { VideoSummary } from '@shared/types/video';

/** The line under a title: "Meditation and practice, 47 minutes". */
export function useAbout() {
  const { t } = useTranslation('videos');
  return ({ subject, durationSec }: VideoSummary) =>
    [subject && t(`subjects.${subject}`), durationSec && (durationSec < 60 ? t('seconds', { count: durationSec }) : t('minutes', { count: Math.round(durationSec / 60) }))]
      .filter(Boolean)
      .join(', ');
}

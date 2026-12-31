import { useTranslation } from 'react-i18next';
import type { CourseVideo } from '@shared/types/catalog';
import type { LessonKind } from '@shared/types/course';
import { duration } from '@/utils/format';

export const LESSON_ICON: Record<LessonKind, string> = { video: 'fas fa-play', text: 'fas fa-align-left', pdf: 'fas fa-file-pdf' };

/** One lesson in the list of a course: number, title, kind or length, and whether it is open. */
export function LessonRow({ lesson: l, current = false, onOpen }: { lesson: CourseVideo; current?: boolean; onOpen: (l: CourseVideo) => void }) {
  const { t } = useTranslation('courses');
  return (
    <div
      className={`video-row video-item ${l.canAccess ? 'open' : 'locked'}${current ? ' current' : ''}`}
      role="button"
      tabIndex={0}
      aria-current={current || undefined}
      onClick={() => onOpen(l)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault(); // Space would also scroll the page
        onOpen(l);
      }}
    >
      <span className="num">{l.order}</span>
      <span className="title deva">
        {l.title}
        <span className="d-block small text-muted fw-normal">
          <i className={`${LESSON_ICON[l.kind]} me-1`}></i> {[t(`kind.${l.kind}`), duration(l.durationSec)].filter(Boolean).join(' · ')}
        </span>
      </span>
      {l.isFree ? (
        <span className="chip sage">{t('free')}</span>
      ) : (
        <span className={`chip ${l.canAccess ? 'sage' : 'rose'}`}>
          <i className={`fa ${l.canAccess ? 'fa-unlock' : 'fa-lock'}`} role="img" aria-label={t(l.canAccess ? 'unlocked' : 'locked')}></i>
        </span>
      )}
    </div>
  );
}

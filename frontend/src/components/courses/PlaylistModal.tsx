import { useQuery } from '@tanstack/react-query';
import Modal from 'bootstrap/js/dist/modal';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CourseVideo } from '@shared/types/catalog';
import type { CourseSummary } from '@shared/types/course';
import { formatRupees } from '@shared/utils/text';
import { courseDetailApi } from '@/api/catalog';
import { useAuth } from '@/providers/AuthProvider';
import { purchaseRequired } from './dialogs';
import { LessonRow } from './LessonList';
import { LessonView } from './LessonView';

interface Props {
  /** The course whose lessons are open, or null when closed. */
  course: CourseSummary | null;
  /** Lesson to start with; otherwise the first one the viewer may open. */
  startWith?: string;
  onClose: () => void;
  onPurchase: (slug: string) => void;
}

/**
 * Lessons of a course (courses.php / course_details.php): the open lesson and the list. Free lessons and
 * lessons of owned courses open; locked ones offer the purchase.
 */
export function PlaylistModal({ course, startWith, onClose, onPurchase }: Props) {
  const { t } = useTranslation('courses');
  const { t: tc } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const { user } = useAuth();
  const { data: lessons, isLoading, isError } = useQuery({
    queryKey: ['course-videos', course?.slug, Boolean(user)],
    queryFn: () => courseDetailApi.videos(course?.slug ?? ''),
    enabled: Boolean(course),
  });
  const current = course ? lessons?.find((l) => l.id === currentId && l.canAccess) : undefined;

  // Open/close the Bootstrap modal with the `course` prop; a playing video stops when it closes.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const modal = Modal.getOrCreateInstance(el);
    const hidden = () => {
      setCurrentId(null);
      onClose();
    };
    el.addEventListener('hidden.bs.modal', hidden);
    if (course) modal.show();
    else modal.hide();
    return () => el.removeEventListener('hidden.bs.modal', hidden);
  }, [course, onClose]);

  useEffect(() => () => Modal.getInstance(ref.current as HTMLElement)?.dispose(), []);

  useEffect(() => {
    if (!course || !lessons) return;
    const open = lessons.filter((l) => l.canAccess);
    setCurrentId((open.find((l) => l.id === startWith) ?? open[0])?.id ?? null);
  }, [course, startWith, lessons]);

  async function openLesson(lesson: CourseVideo) {
    if (lesson.canAccess) return setCurrentId(lesson.id);
    if (!course) return;
    Modal.getInstance(ref.current as HTMLElement)?.hide();
    if (await purchaseRequired(formatRupees(course.price), course.videoCount)) onPurchase(course.slug);
  }

  return (
    <div className="modal fade" id="playlistModal" tabIndex={-1} aria-hidden="true" aria-labelledby="playlistModalTitle" ref={ref}>
      <div className="modal-dialog modal-xl modal-dialog-centered">
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title" id="playlistModalTitle">
              {course ? course.title : t('player.list')}
            </h5>
            <button type="button" className="btn-close" data-bs-dismiss="modal" aria-label={tc('close')}></button>
          </div>
          <div className="modal-body p-0">
            <div className="row g-0">
              <div className={`col-lg-8${!current || current.kind === 'video' ? ' bg-dark' : ''}`}>
                {course && current ? (
                  <LessonView key={current.id} slug={course.slug} lesson={current} />
                ) : (
                  <div className="ratio ratio-16x9">
                    <div className="d-flex align-items-center justify-content-center text-center p-4" style={{ color: '#b9b2c6' }}>
                      {lessons?.length === 0 && t('player.none')}
                      {lessons && lessons.length > 0 && (
                        <span>
                          <i className="fa fa-lock fa-2x mb-3 d-block"></i>
                          {t('player.locked')}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
              <div className="col-lg-4">
                <div className="playlist-list" id="videoPlaylist">
                  {isLoading && (
                    <div className="text-center text-muted p-4">
                      <i className="fas fa-spinner fa-spin"></i> {t('player.loading')}
                    </div>
                  )}
                  {isError && <div className="text-center text-muted p-4">{t('player.error')}</div>}
                  {lessons?.map((l) => (
                    <LessonRow key={l.id} lesson={l} current={l.id === current?.id} onOpen={openLesson} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

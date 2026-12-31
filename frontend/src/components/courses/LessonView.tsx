import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { CourseVideo } from '@shared/types/catalog';
import { courseDetailApi } from '@/api/catalog';
import { RichText } from '@/components/common/RichText';
import { Spinner } from '@/components/ui';

const embed = (id: string) => `https://www.youtube.com/embed/${id}?autoplay=1&rel=0`;

/** The open lesson: video player, text or PDF. */
export function LessonView({ slug, lesson }: { slug: string; lesson: CourseVideo }) {
  const { t } = useTranslation('courses');
  if (lesson.kind === 'text') return <TextLesson slug={slug} lesson={lesson} />;
  if (lesson.kind === 'pdf') return <PdfLesson slug={slug} lesson={lesson} />;
  return (
    <div className="ratio ratio-16x9">
      <iframe
        id="mainVideoPlayer"
        src={embed(lesson.youtubeId ?? '')}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        title={`${t('player.video')}: ${lesson.title}`}
      ></iframe>
    </div>
  );
}

function TextLesson({ slug, lesson }: { slug: string; lesson: CourseVideo }) {
  const { t } = useTranslation('courses');
  const { data, isLoading } = useQuery({ queryKey: ['lesson', slug, lesson.id], queryFn: () => courseDetailApi.lesson(slug, lesson.id) });
  return (
    <article className="lesson-pane lesson-text prose" tabIndex={0} aria-label={lesson.title}>
      <h2 className="h3">{lesson.title}</h2>
      {isLoading ? <Spinner /> : data ? <RichText text={data.body} /> : <p className="text-danger">{t('player.lessonError')}</p>}
    </article>
  );
}

/** Phones can't show a PDF inside a page (some download it at once), so they only get the buttons. */
const showsPdf = () => navigator.pdfViewerEnabled !== false && window.matchMedia('(min-width: 992px)').matches;

function PdfLesson({ slug, lesson }: { slug: string; lesson: CourseVideo }) {
  const { t } = useTranslation('courses');
  const url = courseDetailApi.lessonPdfUrl(slug, lesson.id);
  const inline = showsPdf();
  return (
    <div className={`lesson-pane lesson-pdf${inline ? ' inline' : ''}`}>
      <div className="lesson-pdf-bar">
        <h2 className="h5 mb-0">{lesson.title}</h2>
        <div className="d-flex gap-2">
          <a href={url} target="_blank" rel="noopener" className="btn btn-primary btn-sm">
            <i className="fas fa-book-open"></i> {t('player.pdfOpen')}
          </a>
          <a href={courseDetailApi.lessonPdfUrl(slug, lesson.id, true)} className="btn btn-light btn-sm">
            <i className="fas fa-download"></i> {t('player.pdfDownload')}
          </a>
        </div>
      </div>
      {inline && <iframe src={`${url}#navpanes=0`} title={lesson.title}></iframe>}
    </div>
  );
}

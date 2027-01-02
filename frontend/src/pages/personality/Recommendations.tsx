import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { CourseSummary, Nature } from '@shared/types/course';
import { coursesApi } from '@/api/courses';
import { CourseCard } from '@/components/courses/CourseCard';
import { LessonLink } from '@/components/courses/LessonList';
import { Spinner } from '@/components/ui';
import { matching, type QuizId } from './scoring';

/** Courses for a result. The full list is loaded and searched here: the result never leaves the browser (privacy policy). */
export function Recommendations({ quiz, natures, result, isBalanced }: { quiz: QuizId; natures: Nature[]; result: string; isBalanced: boolean }) {
  const { t } = useTranslation('health');
  const { data, isLoading } = useQuery({ queryKey: ['courses', 'recommended'], queryFn: coursesApi.recommended });
  const found = matching(data ?? [], natures, isBalanced);
  const withLessons = found.filter((r) => r.lessons.length);
  const alone = found.filter((r) => !r.lessons.length);

  return (
    <section className="quiz-courses" aria-labelledby="coursesTitle">
      <h3 id="coursesTitle">{t(`test.coursesTitle.${quiz}`)}</h3>
      {isLoading && <Spinner />}
      {found.length > 0 && <p className="lead">{t('test.coursesLead', { result })}</p>}
      {withLessons.map(({ course, lessons }) => (
        <div className="row g-4 mb-4" key={course.id}>
          <div className="col-md-5 col-lg-4">
            <SuggestedCourse course={course} />
          </div>
          <div className="col-md-7 col-lg-8">
            <div className="card-flat">
              <h4>{t('test.lessonsTitle')}</h4>
              {lessons.map((l) => (
                <LessonLink key={l.id} lesson={{ ...l, course }} showCourse={false} />
              ))}
            </div>
          </div>
        </div>
      ))}
      {alone.length > 0 && (
        <div className="row g-4 mb-4 justify-content-center">
          {alone.map(({ course }) => (
            <div className="col-md-6 col-lg-4" key={course.id}>
              <SuggestedCourse course={course} />
            </div>
          ))}
        </div>
      )}
      {!isLoading && (
        <p className="text-center mb-0">
          <Link to="/courses" className="btn btn-light">
            {t('test.allCourses')}
          </Link>
        </p>
      )}
    </section>
  );
}

function SuggestedCourse({ course }: { course: CourseSummary }) {
  const { t } = useTranslation('health');
  return (
    <CourseCard course={course}>
      <Link to={`/courses/${course.slug}`} className="btn btn-primary btn-sm">
        {t('test.viewCourse')}
      </Link>
    </CourseCard>
  );
}

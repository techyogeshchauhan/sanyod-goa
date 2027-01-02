import type { CourseSummary, HomeCourses, RecommendedCourse } from '@shared/types/course';
import { api, unwrap } from './client';

export const coursesApi = {
  list: () => unwrap<CourseSummary[]>(api.get('/courses')),
  /** For the personality test: all of them, the page picks the ones that fit. */
  recommended: () => unwrap<RecommendedCourse[]>(api.get('/courses', { params: { recommended: 1 } })),
  home: () => unwrap<HomeCourses>(api.get('/courses', { params: { home: 1 } })),
};

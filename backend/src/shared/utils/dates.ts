import { COURSE_ACCESS_YEARS } from '../constants';

const INDIA_OFFSET_MS = 5.5 * 3600 * 1000;

/** Today's date in India ("2026-12-31"), whatever time zone the server or browser uses. */
export function indiaDay(now = new Date()): string {
  return new Date(now.getTime() + INDIA_OFFSET_MS).toISOString().slice(0, 10);
}

/** The moment today began in India. */
export function startOfTodayInIndia(now = new Date()): Date {
  return new Date(Date.parse(`${indiaDay(now)}T00:00:00.000Z`) - INDIA_OFFSET_MS);
}

/** Whether a programme's start day is over in India. "Anytime" programmes have no start date and never pass. */
export function hasPassed(startDate: Date | string | null | undefined, now?: Date): boolean {
  return startDate != null && new Date(startDate) < startOfTodayInIndia(now);
}

/** When course access that starts at `from` ends: the end of the same date a year later, in India. */
export function courseAccessEnd(from: Date): Date {
  const india = new Date(from.getTime() + INDIA_OFFSET_MS);
  const nextDay = Date.UTC(india.getUTCFullYear() + COURSE_ACCESS_YEARS, india.getUTCMonth(), india.getUTCDate() + 1);
  return new Date(nextDay - INDIA_OFFSET_MS - 1);
}

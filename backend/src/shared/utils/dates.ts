const INDIA_OFFSET_MS = 5.5 * 3600 * 1000;

/** The moment today began in India, whatever time zone the server or browser uses. */
export function startOfTodayInIndia(now = new Date()): Date {
  const day = new Date(now.getTime() + INDIA_OFFSET_MS).toISOString().slice(0, 10);
  return new Date(Date.parse(`${day}T00:00:00.000Z`) - INDIA_OFFSET_MS);
}

/** Whether a programme's start day is over in India. "Anytime" programmes have no start date and never pass. */
export function hasPassed(startDate: Date | string | null | undefined, now?: Date): boolean {
  return startDate != null && new Date(startDate) < startOfTodayInIndia(now);
}

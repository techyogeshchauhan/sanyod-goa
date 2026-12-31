import { useQuery } from '@tanstack/react-query';
import type { TopicSummary } from '@shared/types/content';
import { topicsApi } from '@/api/topics';
import { LANG } from '@/i18n/lang';

const STORE_KEY = `sanyod.darshan.${LANG}`;

function stored(): TopicSummary[] | undefined {
  try {
    const list = JSON.parse(window.localStorage.getItem(STORE_KEY) ?? 'null') as unknown;
    return Array.isArray(list) ? (list as TopicSummary[]) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Published Darshan topics, for the menu and the Darshan page. The last list is kept in the browser, so the
 * menu doesn't jump on every page load; it is still checked against the server each time.
 */
export function useDarshanTopics() {
  return useQuery({
    queryKey: ['topics', 'darshan'],
    queryFn: async () => {
      const list = await topicsApi.list('darshan');
      try {
        window.localStorage.setItem(STORE_KEY, JSON.stringify(list));
      } catch {
        // Storage is off or full: the menu simply appears a moment later.
      }
      return list;
    },
    initialData: stored,
    initialDataUpdatedAt: 0,
  });
}

import { useQuery } from '@tanstack/react-query';
import type { TopicSection, TopicSummary } from '@shared/types/content';
import { topicsApi } from '@/api/topics';
import { LANG } from '@/i18n/lang';

const storeKey = (section: TopicSection) => `sanyod.${section}.${LANG}`;

function stored(section: TopicSection): TopicSummary[] | undefined {
  try {
    const list = JSON.parse(window.localStorage.getItem(storeKey(section)) ?? 'null') as unknown;
    return Array.isArray(list) ? (list as TopicSummary[]) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Published topics of a section, for the menu and the section's page. The last list is kept in the browser,
 * so the menu doesn't jump on every page load; it is still checked against the server each time.
 */
export function useTopics(section: TopicSection) {
  return useQuery({
    queryKey: ['topics', section],
    queryFn: async () => {
      const list = await topicsApi.list(section);
      try {
        window.localStorage.setItem(storeKey(section), JSON.stringify(list));
      } catch {
        // Storage is off or full: the menu simply appears a moment later.
      }
      return list;
    },
    initialData: () => stored(section),
    initialDataUpdatedAt: 0,
  });
}

import { useTranslation } from 'react-i18next';
import type { TopicSection } from '@shared/types/content';
import { useTopics } from '@/hooks/useTopics';
import { topicIcon, topicPath } from '@/utils/topics';
import { MENU, type MenuItem, type MenuLink } from './menu';

/** The main menu. "Darshan" follows Home once its first topic is published; health topics lead the Health menu. */
export function useMenu(): MenuItem[] {
  const darshan = useTopicLinks('darshan');
  const health = useTopicLinks('health');
  const [home, ...rest] = MENU as [MenuItem, ...MenuItem[]];
  return [
    home,
    ...(darshan.length ? [{ label: 'darshan', under: ['/darshan'], children: [{ to: '/darshan', label: 'darshanAll', icon: 'fas fa-om' }, ...darshan] } satisfies MenuItem] : []),
    ...rest.map((item) => ('children' in item && item.label === 'health' ? { ...item, children: [...health, ...item.children] } : item)),
  ];
}

/** The top-level topics of a section; empty while nothing is published. */
function useTopicLinks(section: TopicSection): MenuLink[] {
  const { data } = useTopics(section);
  return (data ?? []).filter((t) => !t.parentSlug).map((t) => ({ to: topicPath(section, t.slug), text: t.title, icon: topicIcon(t) }));
}

/** Text of a menu link in the current language. */
export function useLinkText() {
  const { t } = useTranslation('layout');
  return (link: MenuLink) => ('text' in link ? link.text : t(`nav.${link.label}`));
}

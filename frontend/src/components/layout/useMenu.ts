import { useTranslation } from 'react-i18next';
import { useDarshanTopics } from '@/hooks/useDarshanTopics';
import { topicIcon, topicPath } from '@/utils/topics';
import { MENU, type MenuItem, type MenuLink } from './menu';

/** The main menu. "Darshan" follows Home once its first topic is published. */
export function useMenu(): MenuItem[] {
  const darshan = useDarshanLinks();
  if (!darshan.length) return MENU;
  return [MENU[0]!, { label: 'darshan', under: ['/darshan'], children: darshan }, ...MENU.slice(1)];
}

/** "All teachings" and the top-level Darshan topics; empty while nothing is published. */
function useDarshanLinks(): MenuLink[] {
  const { data } = useDarshanTopics();
  if (!data?.length) return [];
  return [
    { to: '/darshan', label: 'darshanAll', icon: 'fas fa-om' },
    ...data.filter((t) => !t.parentSlug).map((t) => ({ to: topicPath('darshan', t.slug), text: t.title, icon: topicIcon(t) })),
  ];
}

/** Text of a menu link in the current language. */
export function useLinkText() {
  const { t } = useTranslation('layout');
  return (link: MenuLink) => ('text' in link ? link.text : t(`nav.${link.label}`));
}

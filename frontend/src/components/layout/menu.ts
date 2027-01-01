import type layout from '@/i18n/en/layout.json';

export type NavKey = keyof (typeof layout)['nav'];
/** A fixed link has a translated `label`; a topic from the database brings its own `text`. */
export type MenuLink = { to: string; icon?: string } & ({ label: NavKey } | { text: string });
export type MenuItem = MenuLink | { label: NavKey; /** Paths that mark the menu as active. */ under: string[]; children: MenuLink[] };

export const HEALTH: MenuLink[] = [
  { to: '/health', label: 'consultation', icon: 'fas fa-user-md' },
  { to: '/personality-test', label: 'personalityTest', icon: 'fas fa-brain' },
];

export const SPIRITUALITY: MenuLink[] = [
  { to: '/videos', label: 'videos', icon: 'fas fa-play-circle' },
  { to: '/spirituality/indian-knowledge', label: 'indianKnowledge', icon: 'fas fa-om' },
  { to: '/spirituality/library', label: 'library', icon: 'fas fa-book-open' },
  { to: '/spirituality/community', label: 'community', icon: 'fas fa-users' },
  { to: '/spirituality/personal-guidance', label: 'guidance', icon: 'fas fa-hands-helping' },
];

export const ABOUT: MenuLink[] = [
  { to: '/about', label: 'aboutUs', icon: 'fas fa-info-circle' },
  { to: '/peace-building', label: 'peaceBuilding', icon: 'fas fa-dove' },
  { to: '/contact', label: 'contact', icon: 'fas fa-envelope' },
];

/** Main menu, also the source of the footer links. */
export const MENU: MenuItem[] = [
  { to: '/', label: 'home' },
  { to: '/courses', label: 'courses' },
  { to: '/books', label: 'books' },
  { to: '/programs', label: 'programmes' },
  { label: 'health', under: ['/health', '/personality-test'], children: HEALTH },
  { label: 'spirituality', under: ['/spirituality', '/videos'], children: SPIRITUALITY },
  { label: 'about', under: ['/about', '/peace-building', '/contact'], children: ABOUT },
];

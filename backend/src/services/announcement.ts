import type { SettingsAttrs } from '../models/Settings';
import { i18nOf } from '../models/i18n';
import type { AdminAnnouncement, AnnouncementState } from '../shared/types/admin';
import type { SiteAnnouncement } from '../shared/types/catalog';
import { indiaDay } from '../shared/utils/dates';

const TEXTS = ['text', 'linkText'] as const;
type Settings = Readonly<Pick<SettingsAttrs, 'announcement'>>;

export function announcementState({ announcement: a }: Settings, today = indiaDay()): AnnouncementState {
  if (!a?.enabled || !a.text) return 'off';
  if (a.endDay && a.endDay < today) return 'ended';
  return a.startDay && a.startDay > today ? 'scheduled' : 'on';
}

/** What visitors see today; null outside its days. */
export function siteAnnouncement(s: Settings): SiteAnnouncement | null {
  const a = s.announcement;
  if (!a || announcementState(s) !== 'on') return null;
  return { id: String(a.changedAt?.getTime() ?? 0), text: a.text, linkText: a.linkText, linkUrl: a.linkUrl, ...i18nOf(a, TEXTS) };
}

export function adminAnnouncement(s: Settings): AdminAnnouncement {
  const a = s.announcement;
  return {
    enabled: a?.enabled ?? false,
    text: a?.text ?? '',
    linkText: a?.linkText ?? '',
    linkUrl: a?.linkUrl ?? '',
    ...i18nOf(a, TEXTS),
    startDay: a?.startDay ?? '',
    endDay: a?.endDay ?? '',
    state: announcementState(s),
  };
}

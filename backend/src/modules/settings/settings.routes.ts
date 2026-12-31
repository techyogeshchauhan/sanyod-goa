import { Router } from 'express';
import { getSettingsCached, type SettingsAttrs } from '../../models/Settings';
import type { PublicSettings } from '../../shared/types/catalog';
import { siteAnnouncement } from '../../services/announcement';
import { browserCache } from '../../services/cache';
import { asyncHandler } from '../../utils/asyncHandler';

export const settingsRouter = Router();

export function toPublicSettings(s: Readonly<SettingsAttrs>): PublicSettings {
  return {
    contactEmail: s.contactEmail ?? '',
    contactPhone: s.contactPhone ?? '',
    location: s.location ?? '',
    workingHours: (s.workingHours ?? []).map((item) => ({ label: item.label ?? '', value: item.value ?? '' })),
    socialLinks: {
      facebook: s.socialLinks?.facebook ?? '',
      twitter: s.socialLinks?.twitter ?? '',
      instagram: s.socialLinks?.instagram ?? '',
      linkedin: s.socialLinks?.linkedin ?? '',
    },
    announcement: siteAnnouncement(s),
  };
}

/** Contact details shown on every page. UPI details come with each book, course and programme. */
settingsRouter.get(
  '/public',
  browserCache(),
  asyncHandler(async (_req, res) => {
    res.json({ data: toPublicSettings(await getSettingsCached()) });
  }),
);

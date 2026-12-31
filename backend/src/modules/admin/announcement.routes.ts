import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { getSettings } from '../../models/Settings';
import { announcementSchema, type AnnouncementInput } from '../../shared/schemas/admin';
import { adminAnnouncement } from '../../services/announcement';
import { asyncHandler } from '../../utils/asyncHandler';
import { audit } from './helpers';

/** The message on top of every page of the website. Content, not a setting: every admin may change it. */
export const announcementRouter = Router();

announcementRouter.get(
  '/announcement',
  asyncHandler(async (_req, res) => {
    res.json({ data: adminAnnouncement(await getSettings()) });
  }),
);

announcementRouter.put(
  '/announcement',
  validate({ body: announcementSchema }),
  asyncHandler(async (req, res) => {
    const input = req.body as AnnouncementInput;
    const s = await getSettings();
    s.announcement = { ...input, i18n: input.i18n, startDay: input.startDay ?? '', endDay: input.endDay ?? '', changedAt: new Date() };
    await s.save();
    const data = adminAnnouncement(s);
    await audit(req, 'announcement.update', 'Settings', s._id, { state: data.state, text: data.text });
    res.json({ data });
  }),
);

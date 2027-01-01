import { Router } from 'express';
import { requireAdmin } from '../../middleware/auth';
import { invalidateOnWrite } from '../../services/cache';
import { accessRouter } from './access.routes';
import { announcementRouter } from './announcement.routes';
import { adminAuthRouter } from './auth/adminAuth.routes';
import { catalogRouter } from './catalog.routes';
import { contentRouter } from './content.routes';
import { exportRouter } from './export.routes';
import { adminGalleryRouter } from './gallery.routes';
import { insightsRouter } from './insights.routes';
import { peopleRouter } from './people.routes';
import { personalDataRouter } from './personalData.routes';
import { salesRouter } from './sales.routes';
import { servicesRouter } from './services.routes';
import { adminVideosRouter } from './videos.routes';

export const adminRouter = Router();

adminRouter.use('/auth', adminAuthRouter);

// Everything below requires an admin session.
adminRouter.use(requireAdmin);
// Admin edits must show on the site at once: clear the public-read cache on every write.
adminRouter.use(invalidateOnWrite);
adminRouter.use(insightsRouter); // key figures, figures of every section, search
adminRouter.use(exportRouter); //   lists as spreadsheet files
adminRouter.use(announcementRouter); // message on top of the website
adminRouter.use(accessRouter); //   who can open which course or book PDF
adminRouter.use(salesRouter); //    dashboard, payments, orders
adminRouter.use(catalogRouter); //  books, courses, videos
adminRouter.use(contentRouter); //  Darshan and Health topics, articles
adminRouter.use('/gallery', adminGalleryRouter); // photos on the home page
adminRouter.use('/channel-videos', adminVideosRouter); // videos of the YouTube channel
adminRouter.use('/personal-data', personalDataRouter); // delete what is stored about a person
adminRouter.use(servicesRouter); // doctors, consultations, events, bookings
adminRouter.use(peopleRouter); //   users, access, messages, newsletter, settings, admins, audit log

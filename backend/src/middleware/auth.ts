import type { Request, RequestHandler } from 'express';
import { Admin, toSessionAdmin } from '../models/Admin';
import { User } from '../models/User';
import type { SessionAdmin, SessionUser } from '../shared/types/auth';
import { AppError, forbidden, unauthenticated } from '../utils/errors';

/** Logged-in user whose account is still active (an admin may deactivate it at any time). */
export const requireUser: RequestHandler = (req, _res, next) => {
  const user = req.session?.user;
  if (!user) return next(unauthenticated());
  User.exists({ _id: user.id, isActive: true })
    .then((found) => {
      if (found) return next();
      req.session.user = undefined;
      next(new AppError(403, 'ACCOUNT_DISABLED', 'Your account has been deactivated. Please use the contact form on our website for assistance.'));
    })
    .catch(next);
};

/**
 * The logged-in user of a page that visitors may also open, or null for visitors and for users the
 * admin has deactivated. Pages behind requireUser use sessionUser() instead.
 */
export async function activeUser(req: Request): Promise<SessionUser | null> {
  const user = req.session?.user;
  return user && (await User.exists({ _id: user.id, isActive: true })) ? user : null;
}

export const requireAdmin: RequestHandler = (req, _res, next) => {
  const sessionAdmin = req.session?.admin;
  if (!sessionAdmin) return next(unauthenticated('Admin login required', 'ADMIN_UNAUTHENTICATED'));
  Admin.findOne({ _id: sessionAdmin.id, isActive: true })
    .then((admin) => {
      if (!admin) {
        return req.session.destroy((err) => {
          if (err) return next(err);
          next(unauthenticated('Admin login required', 'ADMIN_UNAUTHENTICATED'));
        });
      }
      // A session is an identity reference, not the authority for a current role.
      req.session.admin = toSessionAdmin(admin);
      next();
    })
    .catch(next);
};

export const requireSuperAdmin: RequestHandler = (req, _res, next) => {
  if (!req.session?.admin) return next(unauthenticated('Admin login required', 'ADMIN_UNAUTHENTICATED'));
  if (req.session.admin.role !== 'superadmin') return next(forbidden('Super admin access required'));
  next();
};

/** The session user of a route behind requireUser. */
export const sessionUser = (req: Request): SessionUser => req.session.user as SessionUser;
/** The session admin of a route behind requireAdmin. */
export const sessionAdmin = (req: Request): SessionAdmin => req.session.admin as SessionAdmin;

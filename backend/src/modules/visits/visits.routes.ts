import { Router, type CookieOptions, type Request } from 'express';
import { env, isProduction } from '../../config/env';
import { visitLimiter } from '../../middleware/rateLimit';
import { countVisit, visitorCount } from '../../services/visits';
import { indiaDay } from '../../shared/utils/dates';
import { asyncHandler } from '../../utils/asyncHandler';

export const visitsRouter = Router();

/** Holds only the date of the last visit: enough to count each browser once, and once a day. */
export const VISIT_COOKIE = 'sanyod.visit';
const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: env.COOKIE_SECURE || isProduction,
  domain: env.COOKIE_DOMAIN,
  path: '/api/visits',
  maxAge: 400 * 86_400_000, // the longest time browsers accept
};

/** Search engines, link previews, monitoring and scripts. Most never run the page's code, so this is the rest. */
const NOT_A_PERSON = /(?<!cu)bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|externalhit|monitor|uptime|curl|wget|python|java\/|okhttp|axios|postman/i;
const isPerson = (req: Request) => {
  const agent = req.get('user-agent') ?? '';
  return /mozilla/i.test(agent) && !NOT_A_PERSON.test(agent);
};

visitsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json({ data: await visitorCount() });
  }),
);

/** Sent once when the site is opened. Answers with the number, whether the visit counted or not. */
visitsRouter.post(
  '/',
  asyncHandler(async (req, res, next) => {
    const last = String((req.cookies as Record<string, unknown> | undefined)?.[VISIT_COOKIE] ?? '');
    if (isPerson(req) && last < indiaDay()) return next();
    res.json({ data: await visitorCount() });
  }),
  visitLimiter,
  asyncHandler(async (req, res) => {
    await countVisit(!(req.cookies as Record<string, unknown>)[VISIT_COOKIE]);
    res.cookie(VISIT_COOKIE, indiaDay(), cookieOptions);
    res.json({ data: await visitorCount(true) });
  }),
);

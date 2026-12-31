import { rateLimit, ipKeyGenerator, type Options } from 'express-rate-limit';
import type { Request } from 'express';
import { env, isProduction, isTest } from '../config/env';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

function limiter(windowMs: number, limit: number, keyGenerator?: Options['keyGenerator'], options?: Partial<Options>) {
  return rateLimit({
    ...options,
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => isTest || (env.DISABLE_RATE_LIMITS && !isProduction),
    keyGenerator,
    handler: (_req, res) => {
      res.status(429).json({
        error: { code: 'TOO_MANY_REQUESTS', message: 'Too many attempts. Please wait a few minutes and try again.' },
      });
    },
  });
}

const ip = (req: Request) => ipKeyGenerator(req.ip ?? 'unknown');
const bodyField = (req: Request, field: string) =>
  String((req.body as Record<string, unknown> | undefined)?.[field] ?? '').trim().toLowerCase();

export const loginLimiter = limiter(MINUTE, 5, (req) => `${ip(req)}|${bodyField(req, 'email')}`);
/**
 * Failed logins from one address, whichever accounts they were for (loginLimiter counts each account
 * separately). Successful logins don't count: many people may share one connection.
 */
export const loginIpLimiter = limiter(15 * MINUTE, 20, (req) => `login-ip|${ip(req)}`, { skipSuccessfulRequests: true });
export const registerLimiter = limiter(HOUR, 5, (req) => ip(req));
export const forgotPasswordLimiter = limiter(HOUR, 3, (req) => `forgot|${bodyField(req, 'email')}`);
export const forgotPasswordIpLimiter = limiter(HOUR, 10, (req) => `forgot-ip|${ip(req)}`);
export const adminLoginLimiter = limiter(MINUTE, 5, (req) => `admin|${ip(req)}`);
/** Public forms (contact, newsletter…). */
export const formLimiter = limiter(HOUR, 10, (req) => `form|${ip(req)}`);
/** Visits that would raise the visitor counter. Generous: phones of one network often share an address. */
export const visitLimiter = limiter(HOUR, 100, (req) => `visit|${ip(req)}`);
/**
 * Purchases and programme bookings, after requireUser. Per user, not per IP: the customer has already
 * paid, and must not be blocked by other people (or other forms) on the same connection.
 */
export const paymentLimiter = limiter(HOUR, 20, (req) => `payment|${req.session.user?.id ?? ip(req)}`);

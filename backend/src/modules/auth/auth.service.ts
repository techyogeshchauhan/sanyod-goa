import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../../config/env';
import { USER_SESSION_COLLECTION } from '../../config/session';
import { User, toSessionUser, type UserDoc } from '../../models/User';
import { CONFIRM_TOKEN_TTL_HOURS, RESET_TOKEN_TTL_MINUTES } from '../../shared/constants';
import type { LoginInput, RegisterInput, ResetPasswordInput } from '../../shared/schemas/auth';
import type { ResetTokenValidation, SessionUser } from '../../shared/types/auth';
import type { Lang } from '../../shared/utils/i18n';
import { sendMailBriefly, sendMailInBackground } from '../../services/email/mailer';
import { confirmEmail } from '../../services/email/templates/confirmEmail';
import { pageUrl } from '../../services/email/templates/layout';
import { resetPasswordEmail } from '../../services/email/templates/resetPassword';
import { AppError } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { hashPassword, sha256, verifyBcrypt } from '../../utils/passwords';

const invalidCredentials = () => new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');

/** New customers confirm their email address. Without a mail server that is impossible, and no email can reach a stranger either. */
export const emailCheckIsOn = () => Boolean(env.SMTP_HOST);

const RESEND_AFTER_MS = 15 * 60 * 1000;

/**
 * Emails the link that confirms the address, unless one was sent in the last 15 minutes (trying to log in
 * or signing up again must not flood an inbox). False when the mail server does not take the email; then
 * the next call tries again.
 */
async function sendConfirmation(user: UserDoc, lang: Lang): Promise<boolean> {
  const token = randomBytes(32).toString('base64url');
  const emailTokenHash = sha256(token);
  const now = Date.now();
  const claimed = await User.updateOne(
    { _id: user._id, emailConfirmed: false, $or: [{ emailTokenSentAt: null }, { emailTokenSentAt: { $lt: new Date(now - RESEND_AFTER_MS) } }] },
    { $set: { emailTokenHash, emailTokenExpires: new Date(now + CONFIRM_TOKEN_TTL_HOURS * 60 * 60 * 1000), emailTokenSentAt: new Date(now) } },
  );
  if (!claimed.modifiedCount) return true;
  // In the fragment, like the reset link: it is never sent to a server or written to a log.
  const link = `${pageUrl('/login', lang)}#confirm=${token}&email=${encodeURIComponent(user.email)}`;
  const sent = await sendMailBriefly(confirmEmail(user.email, link, CONFIRM_TOKEN_TTL_HOURS, lang));
  if (!sent) await User.updateOne({ _id: user._id, emailTokenHash }, { $unset: { emailTokenSentAt: '' } });
  return sent;
}

export async function register(input: RegisterInput, lang: Lang): Promise<void> {
  const passwordHash = await hashPassword(input.password);
  let user: UserDoc | null;
  try {
    user = await User.create({ name: input.name, email: input.email, passwordHash, emailConfirmed: false, lang });
  } catch (err) {
    // Keep registration responses identical for new and already-registered addresses.
    const duplicate = err as { code?: number; keyPattern?: Record<string, unknown>; keyValue?: Record<string, unknown> };
    if (
      typeof err === 'object' &&
      err !== null &&
      duplicate.code === 11000 &&
      (duplicate.keyPattern?.email || duplicate.keyValue?.email)
    ) {
      // Signed up before, never confirmed and never used: the newest password counts, so that nobody can
      // block an address or prepare its password. Whoever knows it still needs the link from the inbox.
      user = emailCheckIsOn()
        ? await User.findOneAndUpdate({ email: input.email, emailConfirmed: false, lastLoginAt: null }, { $set: { name: input.name, passwordHash, lang } }, { returnDocument: 'after' })
        : null;
    } else throw err;
  }
  // Not awaited: the answer must not take longer for a new address than for a known one.
  if (user && emailCheckIsOn()) void sendConfirmation(user, lang).catch((err) => logger.error({ err }, 'Confirmation email failed'));
}

export async function authenticate(input: LoginInput, lang: Lang): Promise<SessionUser> {
  const user = await User.findOne({ email: input.email }).select('+passwordHash +emailTokenHash +emailTokenExpires');
  if (!user?.passwordHash) {
    await hashPassword(input.password); // keep timing similar for unknown emails
    throw invalidCredentials();
  }

  if (!(await verifyBcrypt(input.password, user.passwordHash))) throw invalidCredentials();
  if (!user.isActive) {
    throw new AppError(403, 'ACCOUNT_DISABLED', 'Your account has been deactivated. Please use the contact form on our website for assistance.');
  }

  if (user.emailConfirmed === false) {
    if (input.confirmToken && user.emailTokenHash === sha256(input.confirmToken) && user.emailTokenExpires && user.emailTokenExpires > new Date()) {
      markConfirmed(user);
    } else if (emailCheckIsOn()) {
      if (!(await sendConfirmation(user, lang))) {
        throw new AppError(503, 'EMAIL_UNAVAILABLE', 'Your email address is not confirmed yet, and we cannot send the confirmation email at the moment. Please try again later or contact us.');
      }
      throw new AppError(403, 'EMAIL_NOT_CONFIRMED', 'Please confirm your email address first: open the link in the newest email we sent you, then log in there. If you cannot find it, look in your spam folder.');
    }
  }

  user.lastLoginAt = new Date();
  user.lang = lang;
  await user.save();
  return toSessionUser(user);
}

function markConfirmed(user: UserDoc) {
  user.emailConfirmed = true;
  user.emailTokenHash = undefined;
  user.emailTokenExpires = undefined;
  user.emailTokenSentAt = undefined;
}

export async function requestPasswordReset(email: string, lang: Lang): Promise<void> {
  const user = await User.findOne({ email, isActive: true });
  if (!user) return; // same response for unknown emails

  const token = randomBytes(32).toString('base64url');
  user.passwordResetTokenHash = sha256(token);
  user.passwordResetExpires = new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60 * 1000);
  await user.save();

  const link = `${pageUrl('/reset-password', lang)}#token=${encodeURIComponent(token)}`;
  // An unconfirmed address may belong to a stranger: don't send them the name somebody typed.
  const name = user.emailConfirmed === false ? undefined : user.name;
  sendMailInBackground(resetPasswordEmail(user.email, name, link, RESET_TOKEN_TTL_MINUTES, lang));
}

async function findByResetToken(token: string) {
  return User.findOne({
    passwordResetTokenHash: sha256(token),
    passwordResetExpires: { $gt: new Date() },
    isActive: true,
  }).select('+passwordResetTokenHash +passwordResetExpires');
}

export async function validateResetToken(token: string): Promise<ResetTokenValidation> {
  const user = await findByResetToken(token);
  return user ? { valid: true, email: user.email } : { valid: false };
}

export async function resetPassword(input: ResetPasswordInput): Promise<SessionUser> {
  const user = await findByResetToken(input.token);
  if (!user) throw new AppError(400, 'RESET_TOKEN_INVALID', 'This reset link is invalid or has expired.');

  user.passwordHash = await hashPassword(input.password);
  user.legacyPasswordHash = undefined;
  user.legacyAlgo = undefined;
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpires = undefined;
  markConfirmed(user); // the reset link came from the same inbox
  user.lastLoginAt = new Date();
  await user.save();

  await revokeUserSessions(user.id as string);
  return toSessionUser(user);
}

/** Deletes every stored session of a user (password change, deactivation). */
export async function revokeUserSessions(userId: string): Promise<void> {
  await mongoose.connection.collection(USER_SESSION_COLLECTION).deleteMany({ 'session.user.id': userId });
}

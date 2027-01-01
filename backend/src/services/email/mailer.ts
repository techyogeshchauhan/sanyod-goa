import nodemailer, { type Transporter } from 'nodemailer';
import { env, isProduction } from '../../config/env';
import { DELETED_EMAIL_DOMAIN } from '../../shared/constants';
import { logger } from '../../utils/logger';

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** Messages "sent" without SMTP (development/tests). Newest last. */
export const outbox: MailMessage[] = [];

let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (!env.SMTP_HOST) return null;
  const security = env.SMTP_SECURITY;
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    // TLS from the first byte (465), or a plain connection that STARTTLS upgrades (587).
    secure: security === 'ssl' || security === 'tls' || (!security && env.SMTP_PORT === 465),
    requireTLS: security === 'starttls',
    ignoreTLS: security === 'none',
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    // The library's own limits are minutes long.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
  });
  return transporter;
}

/** At start-up: says clearly in the log when customers will not receive any email. */
export async function checkMailServer(): Promise<void> {
  const transport = getTransporter();
  if (!transport) {
    if (isProduction) logger.error('SMTP is not configured: no email is sent, and new customers do not confirm their address');
    return;
  }
  try {
    await transport.verify();
  } catch (err) {
    const { code, responseCode } = err as { code?: string; responseCode?: number };
    logger.error({ code, responseCode }, 'The mail server cannot be used: check the SMTP_ settings in .env. Until this works new customers cannot log in, and nobody receives password links or order emails');
  }
}

/**
 * Sends an email, retrying twice. Never throws: a failed email must not fail the user's request.
 * This can take over a minute with a bad mail server, so requests use the two functions below.
 */
async function sendMail(message: MailMessage): Promise<boolean> {
  if (!message.to.trim() || message.to.endsWith(`@${DELETED_EMAIL_DOMAIN}`)) return false;
  const transport = getTransporter();
  if (!transport) {
    if (isProduction) {
      logger.error('SMTP is not configured; email was not sent');
      return false;
    }
    outbox.push(message);
    if (outbox.length > 50) outbox.shift();
    logger.info('Email recorded in the development outbox (SMTP not configured)');
    return true;
  }
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await transport.sendMail({ from: env.MAIL_FROM, ...message });
      return true;
    } catch (err) {
      logger.warn({ err, attempt }, 'Email send failed');
      if (attempt < 3) await new Promise((r) => setTimeout(r, attempt * 1000));
    }
  }
  return false;
}

const inProgress = new Set<Promise<boolean>>();

function startMail(message: MailMessage): Promise<boolean> {
  const sending: Promise<boolean> = sendMail(message)
    .catch((err) => {
      logger.error({ err }, 'Email could not be prepared');
      return false;
    })
    .finally(() => inProgress.delete(sending));
  inProgress.add(sending);
  return sending;
}

/** Sends an email without keeping the user waiting for the mail server. Failures are logged. */
export function sendMailInBackground(message: MailMessage): void {
  void startMail(message);
}

/** Resolves when `work` does, or with `fallback` after `ms`. */
function within<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

/**
 * Sends an email and reports whether it went out within a few seconds. After that the answer is
 * false, but sending continues in the background.
 */
export function sendMailBriefly(message: MailMessage, maxWaitMs = 3_000): Promise<boolean> {
  return within(startMail(message), maxWaitMs, false);
}

/** Gives emails that are still being sent a chance to finish before the server stops. */
export async function finishSendingMail(maxWaitMs = 10_000): Promise<void> {
  await within(Promise.all(inProgress).then(() => undefined), maxWaitMs, undefined);
}

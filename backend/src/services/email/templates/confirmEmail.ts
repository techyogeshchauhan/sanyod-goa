import type { MailMessage } from '../mailer';
import { emailLayout, escapeHtml } from './layout';

/** Sent to a new address. It may belong to a stranger, so nothing typed at sign-up is repeated in it. */
export function confirmEmail(to: string, link: string, ttlHours: number): MailMessage {
  const safeLink = escapeHtml(link);
  const html = emailLayout(
    'Confirm your email address',
    `<h2 style="margin-top: 0;">One last step</h2>
     <p>An account was created on the SANYOD website with this email address. To finish, open this link and log in with the password you chose:</p>
     <p style="text-align: center; margin: 30px 0;">
       <a href="${safeLink}" style="background: linear-gradient(90deg, #dc3545, #fd7e14); color: #fff; padding: 14px 28px; border-radius: 50px; text-decoration: none; font-weight: bold;">Confirm my email</a>
     </p>
     <p>Or copy this link into your browser:<br><span style="word-break: break-all;">${safeLink}</span></p>
     <p style="background: #fff3cd; border: 1px solid #ffeaa7; padding: 15px; border-radius: 5px;">
       The link is valid for ${ttlHours} hours. If you did not create this account, ignore this email: the account cannot be used without it.
     </p>`,
  );
  const text = `One last step\n\nAn account was created on the SANYOD website with this email address. To finish, open this link and log in with the password you chose (valid for ${ttlHours} hours):\n${link}\n\nIf you did not create this account, ignore this email: the account cannot be used without it.`;
  return { to, subject: 'Confirm your email address for SANYOD', html, text };
}

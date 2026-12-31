import type { Lang } from '../../../shared/utils/i18n';
import type { MailMessage } from '../mailer';
import { emailLayout, escapeHtml } from './layout';
import { emailTexts } from './texts';

/** Sent to a new address. It may belong to a stranger, so nothing typed at sign-up is repeated in it. */
export function confirmEmail(to: string, link: string, ttlHours: number, lang: Lang): MailMessage {
  const all = emailTexts(lang);
  const t = all.confirm;
  const safeLink = escapeHtml(link);
  const html = emailLayout(
    t.title,
    `<h2 style="margin-top: 0;">${t.heading}</h2>
     <p>${t.text}</p>
     <p style="text-align: center; margin: 30px 0;">
       <a href="${safeLink}" style="background: linear-gradient(90deg, #dc3545, #fd7e14); color: #fff; padding: 14px 28px; border-radius: 50px; text-decoration: none; font-weight: bold;">${t.button}</a>
     </p>
     <p>${all.reset.copy}<br><span style="word-break: break-all;">${safeLink}</span></p>
     <p style="background: #fff3cd; border: 1px solid #ffeaa7; padding: 15px; border-radius: 5px;">
       ${t.valid(ttlHours)} ${t.ignore}
     </p>`,
    lang,
  );
  return { to, subject: t.subject, html, text: `${t.heading}\n\n${t.text}\n${link}\n\n${t.valid(ttlHours)} ${t.ignore}` };
}

import type { Lang } from '../../../shared/utils/i18n';
import type { MailMessage } from '../mailer';
import { emailLayout, escapeHtml } from './layout';
import { emailTexts } from './texts';

export function resetPasswordEmail(to: string, name: string | undefined, link: string, ttlMinutes: number, lang: Lang): MailMessage {
  const all = emailTexts(lang);
  const t = all.reset;
  const dear = all.dear(name ?? all.reader);
  const safeLink = escapeHtml(link);
  const html = emailLayout(
    t.subject,
    `<h2 style="margin-top: 0;">${escapeHtml(dear)}</h2>
     <p>${t.text}</p>
     <p style="text-align: center; margin: 30px 0;">
       <a href="${safeLink}" style="background: linear-gradient(90deg, #dc3545, #fd7e14); color: #fff; padding: 14px 28px; border-radius: 50px; text-decoration: none; font-weight: bold;">${t.button}</a>
     </p>
     <p>${t.copy}<br><span style="word-break: break-all;">${safeLink}</span></p>
     <p style="background: #fff3cd; border: 1px solid #ffeaa7; padding: 15px; border-radius: 5px;">
       ${t.valid(ttlMinutes)}
     </p>`,
    lang,
  );
  const text = `${dear}\n\n${t.plain(ttlMinutes)}\n${link}\n\n${t.ignore}`;
  return { to, subject: t.subject, html, text };
}

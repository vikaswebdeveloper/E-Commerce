import nodemailer, { type Transporter } from 'nodemailer';
import { config } from '../config.js';

export type Mail = { to: string; subject: string; text: string; replyTo?: string };

/** Strip CR/LF so a value can never smuggle extra headers into a message. */
const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ').trim().slice(0, 200);

let smtpTransport: Transporter | null = null;
const smtp = () => {
  const { host, port, user, pass } = config.mail.smtp;
  smtpTransport ??= nodemailer.createTransport({
    host,
    port,
    secure: port === 465, // 465 = implicit TLS; 587 upgrades with STARTTLS (required below)
    requireTLS: port !== 465,
    auth: user ? { user, pass } : undefined,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  });
  return smtpTransport;
};

/**
 * Sends a plain-text email. Plain text on purpose: user-supplied values (names, messages) can never be
 * interpreted as HTML.
 *
 * Transport: SMTP when SMTP_HOST is set (Mailjet, Brevo, Gmail, ...), otherwise Resend's HTTP API (RESEND_API_KEY).
 * Never throws: a mail outage must not break checkout or signup. Returns whether the mail was accepted.
 * With neither configured the mail is only logged (development) and `false` is returned.
 */
export async function sendMail(to: string, subject: string, text: string, opts: { replyTo?: string } = {}): Promise<boolean> {
  const useSmtp = !!config.mail.smtp.host;
  const configured = config.mail.from && (useSmtp || config.mail.resendKey);
  if (config.isTest && !configured) return false;

  if (!configured) {
    if (!config.isProd) console.log(`[mail:not-sent] to=${to} subject="${subject}"\n${text}\n`);
    else console.warn('[mail] SMTP_HOST (or RESEND_API_KEY) / MAIL_FROM not set: email not sent');
    return false;
  }

  try {
    if (useSmtp) {
      await smtp().sendMail({
        from: config.mail.from,
        to: oneLine(to),
        subject: oneLine(subject),
        text,
        ...(opts.replyTo ? { replyTo: oneLine(opts.replyTo) } : {}),
      });
      return true;
    }
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.mail.resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: config.mail.from,
        to: [oneLine(to)],
        subject: oneLine(subject),
        text,
        ...(opts.replyTo ? { reply_to: oneLine(opts.replyTo) } : {}),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error(`[mail] Resend rejected the message (${res.status})`);
      return false;
    }
    return true;
  } catch (e) {
    console.error('[mail] send failed', (e as Error).message);
    return false;
  }
}

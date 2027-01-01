import fs from 'node:fs/promises';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { env, integrations, isProd } from '../config/env.js';
import { getSettings } from './settingsService.js';

const transport = integrations.email
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE || env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
      // Registration waits for the OTP email, so an unreachable mail server must fail quickly.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    })
  : null;

const escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Email works when SMTP is set, or outside production, where messages are written to storage/outbox. */
export const mailAvailable = () => Boolean(transport) || !isProd;

export async function sendMail({ to, subject, heading, body, code, note, actionLabel, actionUrl }) {
  const brand = (await getSettings())['website.brand_name'];
  const html = `<!doctype html><body style="margin:0;background:#eef1f5;padding:24px;font-family:Arial,sans-serif;color:#0b1626">
<table role="presentation" width="100%" style="max-width:520px;margin:auto;background:#fff;border-radius:14px;overflow:hidden" cellspacing="0">
<tr><td style="background:#0b1626;color:#ffd21f;padding:18px 28px;font-size:18px;font-weight:bold">${escapeHtml(brand)}</td></tr>
<tr><td style="padding:28px"><h1 style="font-size:20px;margin:0 0 12px">${escapeHtml(heading ?? subject)}</h1>
<p style="font-size:15px;line-height:1.55;white-space:pre-line;margin:0 0 20px">${escapeHtml(body)}</p>
${code ? `<p style="margin:0 0 20px;padding:16px;background:#eef1f5;border-radius:9px;text-align:center;font-size:32px;font-weight:bold;letter-spacing:8px">${escapeHtml(code)}</p>` : ''}${note ? `<p style="font-size:13px;line-height:1.55;white-space:pre-line;margin:0;color:#55657a">${escapeHtml(note)}</p>` : ''}${actionUrl ? `<a href="${escapeHtml(actionUrl)}" style="display:inline-block;background:#ffd21f;color:#0b1626;font-weight:bold;padding:12px 20px;border-radius:9px;text-decoration:none">${escapeHtml(actionLabel)}</a>` : ''}
</td></tr></table></body>`;
  const message = { from: env.SMTP_FROM_EMAIL ? { name: brand, address: env.SMTP_FROM_EMAIL } : env.MAIL_FROM, to, subject, html, text: `${body}${code ? `\n\nOTP: ${code}` : ''}${note ? `\n\n${note}` : ''}${actionUrl ? `\n\n${actionLabel}: ${actionUrl}` : ''}` };
  if (transport) return (await transport.sendMail(message)).messageId;
  if (isProd) throw new Error('SMTP is not configured.');
  const dir = path.join(env.STORAGE_DIR, 'outbox');
  await fs.mkdir(dir, { recursive: true });
  const file = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`;
  await fs.writeFile(path.join(dir, file), JSON.stringify(message, null, 2));
  return `outbox:${file}`;
}

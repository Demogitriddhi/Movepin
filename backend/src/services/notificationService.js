import { env, integrations } from '../config/env.js';
import { one, query } from '../config/db.js';
import { getSettings } from './settingsService.js';
import { mailAvailable, sendMail } from './mailService.js';
import { sendSms, sendWhatsapp } from './messagingService.js';
import { minutesFromNow } from '../utils/dates.js';
import { log } from '../utils/logger.js';

const MAX_ATTEMPTS = 4;

/**
 * Queues one notification per channel. Call inside the transaction that caused it, then call
 * `deliverQueued()` after commit, so nothing is sent for work that rolled back.
 */
export async function notify(db, user, { type, title, body, link = null, channels = ['in_app', 'email'], requestId = null, dedupe = null }) {
  const settings = await getSettings();
  const allowed = {
    in_app: true,
    email: Boolean(user.notify_email) && settings['notifications.email_enabled'],
    sms: Boolean(user.notify_sms) && settings['notifications.sms_enabled'],
    whatsapp: Boolean(user.notify_whatsapp) && settings['notifications.whatsapp_enabled'],
  };
  const configured = { in_app: true, email: mailAvailable(), sms: integrations.sms, whatsapp: integrations.whatsapp };
  for (const channel of channels) {
    if (!allowed[channel]) continue;
    const status = channel === 'in_app' ? 'sent' : configured[channel] ? 'queued' : 'skipped';
    await query(
      `INSERT INTO notifications (user_id, contact_request_id, channel, type, title, body, link, status, error, dedupe_key, sent_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE id = id`,
      [user.id, requestId, channel, type, title, body, link, status, status === 'skipped' ? 'Provider is not configured' : null,
        dedupe && `${dedupe}:${channel}`, status === 'sent' ? new Date() : null],
      db,
    );
  }
}

const senders = {
  email: (n) => sendMail({ to: n.email, subject: n.title, body: n.body, actionLabel: 'Open dashboard', actionUrl: n.link && `${env.PUBLIC_APP_URL}${n.link}` }),
  sms: (n) => sendSms(n.mobile, n.title, n.body),
  whatsapp: (n) => sendWhatsapp(n.mobile, n.title, n.body),
};

async function deliver(id) {
  // Claiming the row first means two workers can never send the same message.
  const claim = await query("UPDATE notifications SET status = 'sending', attempts = attempts + 1 WHERE id = ? AND status = 'queued'", [id]);
  if (!claim.affectedRows) return;
  const n = await one('SELECT n.*, u.email, u.mobile FROM notifications n JOIN users u ON u.id = n.user_id WHERE n.id = ?', [id]);
  try {
    const messageId = await senders[n.channel](n);
    await query("UPDATE notifications SET status = 'sent', sent_at = UTC_TIMESTAMP(), provider_message_id = ?, error = NULL WHERE id = ?", [messageId?.slice(0, 120) ?? null, id]);
    if (n.contact_request_id) await markRequestNotified(n.contact_request_id);
  } catch (error) {
    const final = n.attempts >= MAX_ATTEMPTS;
    await query('UPDATE notifications SET status = ?, error = ?, next_attempt_at = ? WHERE id = ?', [
      final ? 'failed' : 'queued', String(error.message).slice(0, 300), final ? null : minutesFromNow(2 ** n.attempts), id]);
    log.warn('notification not delivered', { id, channel: n.channel, attempt: n.attempts, reason: error.message });
  }
}

export const markRequestNotified = (requestId) =>
  query("UPDATE contact_requests SET status = 'notified', notified_at = UTC_TIMESTAMP() WHERE id = ? AND status = 'pending'", [requestId]);

export async function processQueue(limit = 50) {
  await query("UPDATE notifications SET status = 'queued' WHERE status = 'sending' AND updated_at < UTC_TIMESTAMP() - INTERVAL 10 MINUTE");
  const due = await query("SELECT id FROM notifications WHERE status = 'queued' AND (next_attempt_at IS NULL OR next_attempt_at <= UTC_TIMESTAMP()) ORDER BY id LIMIT ?", [limit]);
  for (let i = 0; i < due.length; i += 5) await Promise.all(due.slice(i, i + 5).map((n) => deliver(n.id)));
  return due.length;
}

/** Sends without holding up the HTTP response. The job runner retries anything missed. */
export const deliverQueued = () => { processQueue().catch((error) => log.error('notification queue failed', { error })); };

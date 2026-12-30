import { one, pool, query } from '../config/db.js';
import { integrations } from '../config/env.js';
import { processQueue } from '../services/notificationService.js';
import { reconcilePayment, reconcileRefund } from '../services/paymentService.js';
import { getSettings } from '../services/settingsService.js';
import { expireDue, remindExpiring } from '../services/subscriptionService.js';
import { log } from '../utils/logger.js';

export async function reconcilePayments() {
  if (!integrations.razorpay) return;
  // Closed and failed checkouts are watched for a day too: a slow UPI payment can still be captured.
  const pending = await query(`SELECT * FROM payments WHERE razorpay_order_id IS NOT NULL AND created_at < UTC_TIMESTAMP() - INTERVAL 5 MINUTE
    AND ((status = 'pending' AND created_at > UTC_TIMESTAMP() - INTERVAL 7 DAY) OR (status IN ('failed','cancelled') AND created_at > UTC_TIMESTAMP() - INTERVAL 1 DAY))
    ORDER BY status = 'pending' DESC, id DESC LIMIT 200`);
  const refunds = await query("SELECT * FROM payments WHERE status = 'refund_pending' AND updated_at < UTC_TIMESTAMP() - INTERVAL 10 MINUTE LIMIT 50");
  for (const [rows, work] of [[pending, reconcilePayment], [refunds, reconcileRefund]]) {
    for (const row of rows) await work(row).catch((error) => log.warn('reconciliation skipped a payment', { payment: row.id, reason: error.message }));
  }
}

/** Erases sender details past the retention period and clears dead sessions and tokens. */
export async function purgeOldData() {
  const days = (await getSettings())['privacy.retention_days'];
  await query("UPDATE contact_requests SET scanner_name = NULL, scanner_phone = NULL, ip_hash = NULL, message = '[removed after the retention period]' WHERE created_at < UTC_TIMESTAMP() - INTERVAL ? DAY AND ip_hash IS NOT NULL", [days]);
  await query("DELETE FROM notifications WHERE created_at < UTC_TIMESTAMP() - INTERVAL ? DAY AND type IN ('scan','contact_request')", [days]);
  await query('UPDATE scan_logs SET ip_hash = NULL, device = NULL WHERE created_at < UTC_TIMESTAMP() - INTERVAL ? DAY AND ip_hash IS NOT NULL', [days]);
  await query('DELETE FROM auth_sessions WHERE expires_at < UTC_TIMESTAMP()');
  await query('DELETE FROM auth_tokens WHERE expires_at < UTC_TIMESTAMP()');
  await query('DELETE FROM email_otps WHERE updated_at < UTC_TIMESTAMP() - INTERVAL 1 DAY');
  await query('DELETE FROM scan_blocks WHERE expires_at < UTC_TIMESTAMP()');
}

/** A named database lock lets several API servers run without doing the same job twice. */
async function exclusive(name, work) {
  const conn = await pool.getConnection();
  try {
    const { ok } = await one('SELECT GET_LOCK(?, 0) AS ok', [`parknudge_${name}`], conn);
    if (!ok) return;
    try { await work(); } finally { await query('SELECT RELEASE_LOCK(?)', [`parknudge_${name}`], conn); }
  } catch (error) {
    log.error('job failed', { job: name, error });
  } finally {
    conn.release();
  }
}

const JOBS = [
  ['notifications', 60_000, processQueue],
  ['payments', 5 * 60_000, reconcilePayments],
  ['expiry', 60_000, expireDue],
  ['reminders', 6 * 3_600_000, remindExpiring],
  ['retention', 12 * 3_600_000, purgeOldData],
];

export function startJobs() {
  const timers = [];
  for (const [name, every, work] of JOBS) {
    const run = () => exclusive(name, () => work());
    timers.push(setTimeout(run, 5_000), setInterval(run, every));
  }
  return () => timers.forEach((t) => clearInterval(t));
}

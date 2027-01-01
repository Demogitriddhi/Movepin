import { one, query, transaction } from '../config/db.js';
import { addDays, formatDate } from '../utils/dates.js';
import { conflict, notFound } from '../utils/errors.js';
import { record, SYSTEM } from './activityService.js';
import { notify } from './notificationService.js';
import { ensureQr } from './qrService.js';

/** Marks overdue subscriptions and their QR codes expired. The scan page also checks dates live. */
export async function expireDue() {
  const due = await query("SELECT id FROM subscriptions WHERE status = 'active' AND expires_at <= UTC_TIMESTAMP() LIMIT 500");
  for (const { id } of due) {
    await transaction(async (db) => {
      const sub = await one("SELECT * FROM subscriptions WHERE id = ? AND status = 'active' AND expires_at <= UTC_TIMESTAMP() FOR UPDATE", [id], db);
      if (!sub) return;
      await query("UPDATE subscriptions SET status = 'expired' WHERE id = ?", [id], db);
      await query("UPDATE qr_codes SET status = 'expired' WHERE current_vehicle_id = ? AND status = 'active'", [sub.vehicle_id], db);
      await alertOwner(db, sub, 'Subscription ended', 'Your QR code no longer shows your vehicle. Renew to switch it back on; your printed card will keep working.', 'expired');
      await record({ ...SYSTEM, action: 'subscription.expired', entityType: 'subscription', entityId: id }, db);
    });
  }
  return due.length;
}

export async function remindExpiring() {
  for (const days of [1, 7, 30]) {
    const rows = await query(
      `SELECT * FROM subscriptions WHERE status = 'active' AND expires_at > UTC_TIMESTAMP() AND expires_at <= UTC_TIMESTAMP() + INTERVAL ? DAY
        AND expires_at > UTC_TIMESTAMP() + INTERVAL ? DAY LIMIT 1000`, [days, { 1: 0, 7: 1, 30: 7 }[days]]);
    for (const sub of rows) await alertOwner(undefined, sub, 'Subscription ending soon', `It ends on ${formatDate(sub.expires_at)}. Renew any time; the new year is added to your current end date.`, `remind${days}`);
  }
}

async function alertOwner(db, sub, title, body, key) {
  const user = await one('SELECT * FROM users WHERE id = ?', [sub.user_id], db);
  const vehicle = await one('SELECT registration_number, deleted_at FROM vehicles WHERE id = ?', [sub.vehicle_id], db);
  if (vehicle.deleted_at) return;
  await notify(db, user, { type: 'subscription', title: `${title}: ${vehicle.registration_number}`, body, link: `/dashboard/vehicles/${sub.vehicle_id}`, channels: ['in_app', 'email', 'sms', 'whatsapp'], dedupe: `sub:${sub.id}:${sub.expires_at.getTime()}:${key}` });
}

/** Admin extension without a payment. Only for vehicles whose first payment was confirmed. */
export function extendByAdmin(id, { days, reason }, actor) {
  return transaction(async (db) => {
    const sub = await one('SELECT * FROM subscriptions WHERE id = ? FOR UPDATE', [id], db);
    if (!sub) throw notFound('Subscription');
    if (!sub.starts_at) throw conflict('This subscription has never been paid for, so it cannot be extended.');
    const vehicle = await one('SELECT * FROM vehicles WHERE id = ? FOR UPDATE', [sub.vehicle_id], db);
    if (vehicle.deleted_at) throw conflict('This vehicle has been removed.');
    const now = new Date();
    const end = addDays(sub.status !== 'cancelled' && sub.expires_at > now ? sub.expires_at : now, days);
    await query("UPDATE subscriptions SET status = IF(status = 'suspended', 'suspended', 'active'), expires_at = ?, cancelled_at = NULL WHERE id = ?", [end, id], db);
    const { qr } = await ensureQr(db, vehicle);
    if (sub.status === 'cancelled' && qr.status === 'inactive') await query("UPDATE qr_codes SET status = 'active' WHERE id = ?", [qr.id], db);
    await alertOwner(db, { ...sub, expires_at: end }, 'Subscription extended', `It now runs until ${formatDate(end)}.`, 'extended');
    await record({ ...actor, action: 'subscription.extended', entityType: 'subscription', entityId: id, metadata: { days, until: end, reason } }, db);
    return one('SELECT * FROM subscriptions WHERE id = ?', [id], db);
  });
}

export function setSuspended(id, suspended, reason, actor) {
  return transaction(async (db) => {
    const sub = await one('SELECT * FROM subscriptions WHERE id = ? FOR UPDATE', [id], db);
    if (!sub) throw notFound('Subscription');
    if (suspended ? sub.status !== 'active' : sub.status !== 'suspended') throw conflict(suspended ? 'Only an active subscription can be suspended.' : 'This subscription is not suspended.');
    const status = suspended ? 'suspended' : sub.expires_at > new Date() ? 'active' : 'expired';
    await query('UPDATE subscriptions SET status = ? WHERE id = ?', [status, id], db);
    if (status === 'expired') await query("UPDATE qr_codes SET status = 'expired' WHERE current_vehicle_id = ? AND status = 'active'", [sub.vehicle_id], db);
    await record({ ...actor, action: `subscription.${status}`, entityType: 'subscription', entityId: id, metadata: { reason } }, db);
    return { ...sub, status };
  });
}

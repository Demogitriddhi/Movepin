import QRCode from 'qrcode';
import { env } from '../config/env.js';
import { one, query, transaction } from '../config/db.js';
import * as qrModel from '../models/qrModel.js';
import { decrypt, encrypt, randomReference, randomToken, sha256 } from '../utils/crypto.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { record } from './activityService.js';
import { ensureCourierOrder, replaceCourierOrder } from './courierService.js';
import { getSettings } from './settingsService.js';

export const scanUrl = (qr) => `${env.PUBLIC_APP_URL}/s/${decrypt(qr.token_encrypted)}`;

const QR_OPTIONS = { errorCorrectionLevel: 'Q', color: { dark: '#0B1626', light: '#FFFFFF' } };
export const qrPng = (qr, width = 1024) => QRCode.toBuffer(scanUrl(qr), { ...QR_OPTIONS, margin: 4, width });
export const qrMatrix = (qr) => QRCode.create(scanUrl(qr), QR_OPTIONS).modules;

/** The one rule for "has a paid, running subscription". Checks the date itself, so it never waits for the expiry job. */
export const isLive = (subscription) => subscription?.status === 'active' && subscription.expires_at > new Date();

async function insertQr(db, vehicle, status = 'active') {
  const token = randomToken(24);
  const { insertId } = await query(
    'INSERT INTO qr_codes (user_id, vehicle_id, current_vehicle_id, reference, token_hash, token_encrypted, status) VALUES (?,?,?,?,?,?,?)',
    [vehicle.user_id, vehicle.id, vehicle.id, randomReference(), sha256(token), encrypt(token), status],
    db,
  );
  return qrModel.findById(insertId, db);
}

/** Issues the vehicle's QR, or brings an expired one back. Only called once a payment is confirmed. */
export async function ensureQr(db, vehicle) {
  const current = await qrModel.currentForVehicle(vehicle.id, db, 'FOR UPDATE');
  if (!current) return { qr: await insertQr(db, vehicle), created: true };
  if (current.status === 'expired') {
    await query("UPDATE qr_codes SET status = 'active' WHERE id = ?", [current.id], db);
    current.status = 'active';
  }
  return { qr: current, created: false };
}

/** Repairs a paid vehicle that has no QR. Never creates one without a live, paid subscription. */
export function generateForVehicle(vehicleId, userId, actor) {
  return transaction(async (db) => {
    const vehicle = await one('SELECT * FROM vehicles WHERE id = ? AND user_id = ? AND deleted_at IS NULL FOR UPDATE', [vehicleId, userId], db);
    if (!vehicle) throw notFound('Vehicle');
    const subscription = await one('SELECT * FROM subscriptions WHERE vehicle_id = ?', [vehicleId], db);
    if (!isLive(subscription)) throw conflict('The QR code is created after the subscription payment is confirmed.', 'SUBSCRIPTION_REQUIRED');
    const { qr, created } = await ensureQr(db, vehicle);
    if (created) {
      await ensureCourierOrder(db, vehicle, qr);
      await record({ ...actor, action: 'qr.generated', entityType: 'qr', entityId: qr.id }, db);
    }
    return qr;
  });
}

async function loadForChange(db, id, userId) {
  const qr = userId ? await qrModel.findOwned(id, userId, db, 'FOR UPDATE') : await qrModel.findById(id, db, 'FOR UPDATE');
  if (!qr) throw notFound('QR code');
  if (qr.status === 'replaced') throw conflict('This QR code was replaced and cannot be changed.', 'QR_REPLACED');
  return qr;
}

/** `userId` is null for admins. Owners cannot lift a suspension. */
export function setQrStatus(id, status, { userId = null, actor, reason = null }) {
  return transaction(async (db) => {
    const qr = await loadForChange(db, id, userId);
    if (userId && qr.status === 'suspended') throw forbidden('This QR code was suspended by our team. Please contact support.', 'QR_SUSPENDED');
    if (status === 'active') {
      const subscription = await one('SELECT * FROM subscriptions WHERE vehicle_id = ?', [qr.vehicle_id], db);
      if (!isLive(subscription)) throw conflict('Renew the subscription to activate this QR code.', 'SUBSCRIPTION_REQUIRED');
    }
    if (qr.status !== status) {
      await query('UPDATE qr_codes SET status = ? WHERE id = ?', [status, id], db);
      await record({ ...actor, action: `qr.${status}`, entityType: 'qr', entityId: id, metadata: { from: qr.status, reason } }, db);
    }
    return { ...qr, status };
  });
}

/** Replaces the token in one transaction: the old code stops working the moment the new one exists. */
export async function regenerateQr(id, { userId = null, actor, reason = null }) {
  const settings = await getSettings();
  return transaction(async (db) => {
    const qr = await loadForChange(db, id, userId);
    if (userId && qr.status === 'suspended') throw forbidden('This QR code was suspended by our team. Please contact support.', 'QR_SUSPENDED');
    const subscription = await one('SELECT * FROM subscriptions WHERE vehicle_id = ?', [qr.vehicle_id], db);
    if (!isLive(subscription)) throw conflict('Renew the subscription before replacing this QR code.', 'SUBSCRIPTION_REQUIRED');
    if (userId) {
      const { used } = await one("SELECT COUNT(*) AS used FROM qr_codes WHERE vehicle_id = ? AND status = 'replaced' AND replaced_at > UTC_TIMESTAMP() - INTERVAL 1 YEAR", [qr.vehicle_id], db);
      if (used >= settings['qr.max_regenerations_per_year']) throw badRequest('You have used all QR replacements for this vehicle this year. Please contact support.', 'REGENERATION_LIMIT');
    }
    const vehicle = await one('SELECT * FROM vehicles WHERE id = ?', [qr.vehicle_id], db);
    await query("UPDATE qr_codes SET status = 'replaced', current_vehicle_id = NULL, replaced_at = UTC_TIMESTAMP() WHERE id = ?", [id], db);
    const fresh = await insertQr(db, vehicle, qr.status === 'expired' ? 'active' : qr.status);
    if (settings['courier.reprint_on_regenerate']) await replaceCourierOrder(db, vehicle, qr, fresh);
    await record({ ...actor, action: 'qr.regenerated', entityType: 'qr', entityId: fresh.id, metadata: { replaced: id, reason } }, db);
    return fresh;
  });
}

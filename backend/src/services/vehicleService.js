import { one, query, transaction } from '../config/db.js';
import { conflict, forbidden, notFound } from '../utils/errors.js';
import { record } from './activityService.js';
import { removeImage } from './imageService.js';

export const VEHICLE_SELECT = `v.id, v.user_id, v.vehicle_type, v.registration_number, v.brand, v.model, v.colour, v.status, v.disabled_by, v.deleted_at, v.created_at, v.updated_at,
  (v.image_file IS NOT NULL) AS has_image, s.id AS subscription_id, s.status AS subscription_status, s.starts_at, s.expires_at, s.plan_id,
  q.id AS qr_id, q.status AS qr_status, q.reference AS qr_reference, q.scan_count, q.last_scanned_at`;
export const VEHICLE_FROM = `vehicles v LEFT JOIN subscriptions s ON s.vehicle_id = v.id LEFT JOIN qr_codes q ON q.current_vehicle_id = v.id`;

export async function getVehicle(id, userId = null, db) {
  const vehicle = await one(`SELECT ${VEHICLE_SELECT} FROM ${VEHICLE_FROM} WHERE v.id = ?${userId ? ' AND v.user_id = ? AND v.deleted_at IS NULL' : ''}`, userId ? [id, userId] : [id], db);
  if (!vehicle) throw notFound('Vehicle');
  return vehicle;
}

export async function addVehicle(userId, input, actor) {
  const { insertId } = await query(
    'INSERT INTO vehicles (user_id, vehicle_type, registration_number, live_registration, brand, model, colour) VALUES (?,?,?,?,?,?,?)',
    [userId, input.vehicle_type, input.registration_number, input.registration_number, input.brand, input.model, input.colour]);
  await record({ ...actor, action: 'vehicle.created', entityType: 'vehicle', entityId: insertId });
  return getVehicle(insertId, userId);
}

/** Owners cannot change the plate once a QR exists; that would move a paid QR to another vehicle. */
export async function editVehicle(id, input, { userId = null, actor }) {
  const vehicle = await getVehicle(id, userId);
  const plate = input.registration_number ?? vehicle.registration_number;
  if (vehicle.deleted_at) throw conflict('This vehicle has been removed.');
  if (userId && vehicle.qr_id && plate !== vehicle.registration_number) throw conflict('The registration number is locked once a QR code is issued. Please contact support to correct it.', 'REGISTRATION_LOCKED');
  const merged = { ...vehicle, ...input };
  await query('UPDATE vehicles SET vehicle_type = ?, registration_number = ?, live_registration = ?, brand = ?, model = ?, colour = ? WHERE id = ?', [merged.vehicle_type, plate, plate, merged.brand, merged.model, merged.colour, id]);
  await record({ ...actor, action: 'vehicle.updated', entityType: 'vehicle', entityId: id, metadata: { fields: Object.keys(input) } });
  return getVehicle(id, userId);
}

export async function setVehicleStatus(id, status, { userId = null, actor }) {
  const vehicle = await getVehicle(id, userId);
  if (vehicle.deleted_at) throw conflict('This vehicle has been removed.');
  if (userId && status === 'active' && vehicle.disabled_by === 'admin') throw forbidden('This vehicle was deactivated by our team. Please contact support.');
  await query('UPDATE vehicles SET status = ?, disabled_by = ? WHERE id = ?', [status, status === 'active' ? null : userId ? 'user' : (vehicle.disabled_by ?? 'admin'), id]);
  await record({ ...actor, action: `vehicle.${status}`, entityType: 'vehicle', entityId: id });
  return getVehicle(id, userId);
}

/** Never paid: deleted outright. Has payment history: archived and its plate freed. */
export async function deleteVehicle(id, userId, actor) {
  const image = await transaction(async (db) => {
    const vehicle = await one('SELECT * FROM vehicles WHERE id = ? AND user_id = ? AND deleted_at IS NULL FOR UPDATE', [id, userId], db);
    if (!vehicle) throw notFound('Vehicle');
    const subscription = await one('SELECT * FROM subscriptions WHERE vehicle_id = ?', [id], db);
    if (['active', 'suspended'].includes(subscription?.status) && subscription.expires_at > new Date()) {
      throw conflict('Cancel this vehicle\'s subscription before deleting it.', 'SUBSCRIPTION_ACTIVE');
    }
    if (subscription) {
      await query("UPDATE vehicles SET deleted_at = UTC_TIMESTAMP(), live_registration = NULL, status = 'inactive', image_file = NULL WHERE id = ?", [id], db);
      await query("UPDATE qr_codes SET status = 'inactive' WHERE current_vehicle_id = ? AND status IN ('active','expired')", [id], db);
    } else {
      await query('DELETE FROM vehicles WHERE id = ?', [id], db);
    }
    await record({ ...actor, action: subscription ? 'vehicle.archived' : 'vehicle.deleted', entityType: 'vehicle', entityId: id, metadata: { registration_number: vehicle.registration_number } }, db);
    return vehicle.image_file;
  });
  await removeImage(image);
}

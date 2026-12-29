import { one } from '../config/db.js';

export const findOwned = (id, userId, db, lock = '') =>
  one(`SELECT * FROM qr_codes WHERE id = ? AND user_id = ? ${lock}`, [id, userId], db);
export const findById = (id, db, lock = '') => one(`SELECT * FROM qr_codes WHERE id = ? ${lock}`, [id], db);
export const currentForVehicle = (vehicleId, db, lock = '') =>
  one(`SELECT * FROM qr_codes WHERE current_vehicle_id = ? ${lock}`, [vehicleId], db);

/** Everything the scan page needs to decide whether to show the vehicle. */
export const findForScan = (tokenHash) =>
  one(
    `SELECT q.id AS qr_id, q.status AS qr_status, q.reference,
            v.id AS vehicle_id, v.registration_number, v.vehicle_type, v.brand, v.model, v.colour, v.status AS vehicle_status, v.deleted_at,
            u.id AS user_id, u.full_name, u.display_name, u.name_visibility, u.call_mode, u.mobile, u.status AS user_status,
            u.notify_email, u.notify_sms, u.notify_whatsapp,
            s.status AS subscription_status, s.expires_at
       FROM qr_codes q
       JOIN vehicles v ON v.id = q.vehicle_id
       JOIN users u ON u.id = q.user_id
       LEFT JOIN subscriptions s ON s.vehicle_id = q.vehicle_id
      WHERE q.token_hash = ?`,
    [tokenHash],
  );

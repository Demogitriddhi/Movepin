import { COURIER_TRANSITIONS } from '../config/constants.js';
import { one, query, transaction } from '../config/db.js';
import { record } from './activityService.js';
import { deliverQueued, notify } from './notificationService.js';
import * as shiprocket from './shiprocketService.js';
import { AppError, conflict, notFound } from '../utils/errors.js';

const addEvent = (db, orderId, status, note = null) =>
  query('INSERT INTO courier_events (courier_order_id, status, note) VALUES (?,?,?)', [orderId, status, note], db);

/** Creates the card order with a copy of the owner's current address. */
export async function createCourierOrder(db, vehicle, qr, note = 'Card order created') {
  const user = await one('SELECT * FROM users WHERE id = ?', [vehicle.user_id], db);
  const { insertId } = await query(
    'INSERT INTO courier_orders (user_id, vehicle_id, qr_code_id, customer_name, address_line, city, state, pincode, phone) VALUES (?,?,?,?,?,?,?,?,?)',
    [user.id, vehicle.id, qr.id, user.full_name, user.address_line, user.city, user.state, user.pincode, user.mobile],
    db,
  );
  await addEvent(db, insertId, 'pending', note);
  return insertId;
}

export async function ensureCourierOrder(db, vehicle, qr) {
  const existing = await one('SELECT id FROM courier_orders WHERE qr_code_id = ?', [qr.id], db);
  return existing?.id ?? createCourierOrder(db, vehicle, qr);
}

/** After a QR change: re-point an unprinted card, or void a printed one and start again. */
export async function replaceCourierOrder(db, vehicle, oldQr, newQr) {
  const open = await one("SELECT * FROM courier_orders WHERE qr_code_id = ? AND status IN ('pending','processing','printed') ORDER BY id DESC LIMIT 1 FOR UPDATE", [oldQr.id], db);
  if (open && open.status !== 'printed') {
    await query('UPDATE courier_orders SET qr_code_id = ? WHERE id = ?', [newQr.id, open.id], db);
    return addEvent(db, open.id, open.status, 'QR code replaced before printing');
  }
  if (open) {
    await query("UPDATE courier_orders SET status = 'failed' WHERE id = ?", [open.id], db);
    await addEvent(db, open.id, 'failed', 'Card voided: its QR code was replaced');
  }
  return createCourierOrder(db, vehicle, newQr, 'Replacement card order created');
}

const TITLES = {
  dispatched: 'Your QR card is on its way',
  in_transit: 'Your QR card is in transit',
  delivered: 'Your QR card was delivered',
  failed: 'There was a problem delivering your QR card',
  returned: 'Your QR card was returned to us',
};

export async function updateCourierOrder(id, changes, actor) {
  const updated = await transaction(async (db) => {
    const order = await one('SELECT * FROM courier_orders WHERE id = ? FOR UPDATE', [id], db);
    if (!order) throw notFound('Courier order');
    const next = changes.status && changes.status !== order.status ? changes.status : null;
    if (next && !COURIER_TRANSITIONS[order.status].includes(next)) {
      throw conflict(`An order that is ${order.status.replace('_', ' ')} cannot move to ${next.replace('_', ' ')}.`, 'INVALID_TRANSITION');
    }
    const merged = { ...order, ...changes };
    if (next === 'dispatched' && !(merged.courier_partner && merged.tracking_number)) {
      throw new AppError(422, 'VALIDATION_FAILED', 'Add the courier partner and tracking number before dispatching.', { fields: { tracking_number: 'Required to dispatch' } });
    }
    if (next) {
      const qr = await one('SELECT status FROM qr_codes WHERE id = ?', [order.qr_code_id], db);
      if (qr.status === 'replaced' && ['processing', 'printed', 'dispatched'].includes(next)) throw conflict('This card carries a replaced QR code. Use the newer order for this vehicle.', 'QR_REPLACED');
    }
    await query(
      `UPDATE courier_orders SET courier_partner = ?, tracking_number = ?, tracking_url = ?, provider_order_id = ?, status = ?,
        dispatched_at = IF(? = 'dispatched', UTC_TIMESTAMP(), dispatched_at), delivered_at = IF(? = 'delivered', UTC_TIMESTAMP(), delivered_at) WHERE id = ?`,
      [merged.courier_partner, merged.tracking_number, merged.tracking_url, merged.provider_order_id, merged.status, next, next, id],
      db,
    );
    if (next || changes.note) await addEvent(db, id, merged.status, changes.note ?? null);
    if (next && TITLES[next]) {
      const user = await one('SELECT * FROM users WHERE id = ?', [order.user_id], db);
      const tracking = merged.tracking_number ? ` ${merged.courier_partner} tracking number: ${merged.tracking_number}.` : '';
      await notify(db, user, { type: 'courier', title: TITLES[next], body: `Status: ${next.replace('_', ' ')}.${tracking}`, link: '/dashboard/deliveries', channels: next === 'in_transit' ? ['in_app'] : ['in_app', 'email', 'sms', 'whatsapp'] });
    }
    await record({ ...actor, action: 'courier.updated', entityType: 'courier', entityId: id, metadata: { from: order.status, to: merged.status } }, db);
    return one('SELECT * FROM courier_orders WHERE id = ?', [id], db);
  });
  deliverQueued();
  return updated;
}

export async function bookWithShiprocket(id, actor) {
  const order = await one('SELECT * FROM courier_orders WHERE id = ?', [id]);
  if (!order) throw notFound('Courier order');
  if (!['processing', 'printed'].includes(order.status) || order.tracking_number) throw conflict('Only a processing or printed order without tracking can be booked.');
  const user = await one('SELECT email FROM users WHERE id = ?', [order.user_id]);
  const booked = await shiprocket.book(order, user.email);
  return updateCourierOrder(id, { ...booked, note: 'Booked with Shiprocket' }, actor);
}

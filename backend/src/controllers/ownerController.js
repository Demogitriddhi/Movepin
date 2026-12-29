import { one, query, transaction } from '../config/db.js';
import * as qrModel from '../models/qrModel.js';
import { byUser, record } from '../services/activityService.js';
import { cardPdf } from '../services/cardService.js';
import * as contact from '../services/contactService.js';
import { ensureCourierOrder } from '../services/courierService.js';
import { markRequestNotified } from '../services/notificationService.js';
import * as payments from '../services/paymentService.js';
import * as qrs from '../services/qrService.js';
import { badRequest, conflict, notFound } from '../utils/errors.js';
import { paginate } from '../utils/pagination.js';
import { log } from '../utils/logger.js';

const QR_PUBLIC = `q.id, q.vehicle_id, q.reference, q.status, q.scan_count, q.last_scanned_at, q.replaced_at, q.created_at,
  v.registration_number, v.vehicle_type, v.brand, v.model, s.status AS subscription_status, s.expires_at`;
const QR_FROM = 'qr_codes q JOIN vehicles v ON v.id = q.vehicle_id LEFT JOIN subscriptions s ON s.vehicle_id = q.vehicle_id';
const PAYMENT = `p.id, p.vehicle_id, p.purpose, p.receipt, p.amount_paise, p.base_paise, p.gst_rate_bps, p.gst_paise, p.currency, p.duration_days, p.status, p.razorpay_order_id, p.razorpay_payment_id,
  p.method, p.error_description, p.paid_at, p.period_start, p.period_end, p.refunded_paise, p.refunded_at, p.created_at, v.registration_number, pl.name AS plan_name`;
const PAYMENT_FROM = 'payments p JOIN vehicles v ON v.id = p.vehicle_id JOIN subscription_plans pl ON pl.id = p.plan_id';
const REQUEST = 'r.id, r.vehicle_id, r.request_type, r.message, r.scanner_name, r.scanner_phone, r.status, r.owner_reply, r.notified_at, r.acknowledged_at, r.resolved_at, r.created_at, v.registration_number';
const COURIER = 'c.id, c.vehicle_id, c.customer_name, c.address_line, c.city, c.state, c.pincode, c.phone, c.order_date, c.courier_partner, c.tracking_number, c.tracking_url, c.dispatched_at, c.delivered_at, c.status, v.registration_number, q.reference';
const COURIER_FROM = 'courier_orders c JOIN vehicles v ON v.id = c.vehicle_id JOIN qr_codes q ON q.id = c.qr_code_id';

export async function dashboard(req, res) {
  const id = req.user.id;
  const [counts, expiring, notifications, recentPayments, openRequests] = await Promise.all([
    one(`SELECT COUNT(*) AS vehicles, COALESCE(SUM(q.status = 'active'), 0) AS active_qr, COALESCE(SUM(q.id IS NOT NULL AND q.status <> 'active'), 0) AS inactive_qr,
           COALESCE(SUM(q.id IS NULL), 0) AS without_qr
           FROM vehicles v LEFT JOIN qr_codes q ON q.current_vehicle_id = v.id WHERE v.user_id = ? AND v.deleted_at IS NULL`, [id]),
    query(`SELECT s.id, s.vehicle_id, s.status, s.expires_at, v.registration_number FROM subscriptions s JOIN vehicles v ON v.id = s.vehicle_id
            WHERE s.user_id = ? AND v.deleted_at IS NULL AND s.starts_at IS NOT NULL AND s.status IN ('active','expired') ORDER BY s.expires_at LIMIT 5`, [id]),
    query("SELECT id, type, title, body, link, read_at, created_at FROM notifications WHERE user_id = ? AND channel = 'in_app' ORDER BY id DESC LIMIT 6", [id]),
    query(`SELECT ${PAYMENT} FROM ${PAYMENT_FROM} WHERE p.user_id = ? ORDER BY p.id DESC LIMIT 5`, [id]),
    query(`SELECT ${REQUEST} FROM contact_requests r JOIN vehicles v ON v.id = r.vehicle_id WHERE r.user_id = ? AND r.status IN ('pending','notified') ORDER BY r.id DESC LIMIT 3`, [id]),
  ]);
  const numeric = Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, Number(v)]));
  res.json({ counts: numeric, expiring, notifications, payments: recentPayments, open_requests: openRequests });
}

// ── QR codes ──
export async function listQrs(req, res) {
  res.json({ items: await query(`SELECT ${QR_PUBLIC} FROM ${QR_FROM} WHERE q.user_id = ? AND v.deleted_at IS NULL ORDER BY (q.status = 'replaced'), q.id DESC`, [req.user.id]) });
}
async function requireLive(vehicleId, message, db) {
  if (!qrs.isLive(await one('SELECT status, expires_at FROM subscriptions WHERE vehicle_id = ?', [vehicleId], db))) throw conflict(message, 'SUBSCRIPTION_REQUIRED');
}
async function ownedQr(req) {
  const qr = await qrModel.findOwned(req.valid.params.id, req.user.id);
  if (!qr) throw notFound('QR code');
  return qr;
}
async function present(qr) {
  const row = await one(`SELECT ${QR_PUBLIC} FROM ${QR_FROM} WHERE q.id = ?`, [qr.id]);
  return { ...row, scan_url: qr.status === 'replaced' ? null : qrs.scanUrl(qr) };
}
export const getQr = async (req, res) => res.json({ qr: await present(await ownedQr(req)) });
export const generateQr = async (req, res) => res.json({ qr: await present(await qrs.generateForVehicle(req.valid.body.vehicle_id, req.user.id, byUser(req))) });
export const activateQr = async (req, res) => res.json({ qr: await present(await qrs.setQrStatus(req.valid.params.id, 'active', { userId: req.user.id, actor: byUser(req) })) });
export const deactivateQr = async (req, res) => res.json({ qr: await present(await qrs.setQrStatus(req.valid.params.id, 'inactive', { userId: req.user.id, actor: byUser(req) })) });
export const regenerateQr = async (req, res) => res.json({ qr: await present(await qrs.regenerateQr(req.valid.params.id, { userId: req.user.id, actor: byUser(req) })) });

async function downloadableQr(req) {
  const qr = await ownedQr(req);
  if (qr.status === 'replaced') throw conflict('This QR code was replaced. Download the current one.', 'QR_REPLACED');
  await requireLive(qr.vehicle_id, 'Renew the subscription to download this QR code.');
  return qr;
}
const disposition = (req) => (req.query.download ? 'attachment' : 'inline');
export async function qrImage(req, res) {
  const qr = await downloadableQr(req);
  res.set({ 'Cache-Control': 'private, no-store', 'Content-Disposition': `${disposition(req)}; filename="${qr.reference}.png"` }).type('png').send(await qrs.qrPng(qr));
}
export async function qrCard(req, res) {
  const qr = await downloadableQr(req);
  res.set({ 'Cache-Control': 'private, no-store', 'Content-Disposition': `${disposition(req)}; filename="${qr.reference}-card.pdf"` }).type('pdf').send(await cardPdf([qr]));
}

// ── Subscriptions and payments ──
export async function listSubscriptions(req, res) {
  res.json({ items: await query(
    `SELECT s.id, s.vehicle_id, s.status, s.starts_at, s.expires_at, s.cancelled_at, p.name AS plan_name, v.registration_number, v.vehicle_type, v.brand, v.model
       FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id JOIN vehicles v ON v.id = s.vehicle_id
      WHERE s.user_id = ? AND v.deleted_at IS NULL ORDER BY s.id DESC`, [req.user.id]) });
}
export async function cancelSubscription(req, res) {
  const { id, status } = await payments.cancelSubscription(req.valid.params.id, { userId: req.user.id, actor: byUser(req) });
  res.json({ subscription: { id, status } });
}

const ownedPayment = async (id, userId) => {
  const row = await one(`SELECT ${PAYMENT} FROM ${PAYMENT_FROM} WHERE p.id = ? AND p.user_id = ?`, [id, userId]);
  if (!row) throw notFound('Payment');
  return row;
};
export async function startPayment(req, res) {
  res.status(201).json(await payments.startPayment({ user: req.user, vehicleId: req.valid.body.vehicle_id, planId: req.valid.body.plan_id, ip: req.ip }));
}
export async function verifyPayment(req, res) {
  const id = await payments.verifyCheckout(req.user.id, req.valid.body);
  res.json({ payment: await ownedPayment(id, req.user.id) });
}
export async function listPayments(req, res) {
  const { page, limit, status } = req.valid.query;
  res.json(await paginate({ select: PAYMENT, from: PAYMENT_FROM, where: [['p.user_id = ?', req.user.id], ...(status ? [['p.status = ?', status]] : [])], order: 'p.id DESC', page, limit }));
}
export const getPayment = async (req, res) => res.json({ payment: await ownedPayment(req.valid.params.id, req.user.id) });
export async function refreshPayment(req, res) {
  const payment = await ownedPayment(req.valid.params.id, req.user.id);
  if (['pending', 'failed', 'cancelled'].includes(payment.status) && payment.razorpay_order_id) {
    try { await payments.reconcilePayment(payment); } catch (error) { log.warn('payment refresh failed', { payment: payment.id, reason: error.message }); }
  }
  res.json({ payment: await ownedPayment(payment.id, req.user.id) });
}

export async function cancelPayment(req, res) {
  const payment = await ownedPayment(req.valid.params.id, req.user.id);
  if (payment.status === 'pending' && payment.razorpay_order_id) await payments.abandonPayment(payment);
  res.json({ payment: await ownedPayment(payment.id, req.user.id) });
}

// ── Requests, notifications, scans ──
export async function listRequests(req, res) {
  const { page, limit, status, vehicle_id: vehicleId } = req.valid.query;
  const where = [['r.user_id = ?', req.user.id]];
  if (status) where.push(['r.status = ?', status]);
  if (vehicleId) where.push(['r.vehicle_id = ?', vehicleId]);
  const result = await paginate({ select: REQUEST, from: 'contact_requests r JOIN vehicles v ON v.id = r.vehicle_id', where, order: 'r.id DESC', page, limit });
  // Seeing a request in the dashboard counts as being notified.
  await Promise.all(result.items.filter((r) => r.status === 'pending').map(async (r) => { await markRequestNotified(r.id); r.status = 'notified'; }));
  res.json(result);
}
export async function updateRequest(req, res) {
  const { id, status, owner_reply } = await contact.updateRequest(req.valid.params.id, req.valid.body, { userId: req.user.id, actor: byUser(req) });
  res.json({ request: { id, status, owner_reply } });
}
export async function blockSender(req, res) {
  await contact.blockSender(req.valid.params.id, req.user.id, byUser(req));
  res.json({ message: 'This sender cannot message you for 7 days.' });
}
export async function listNotifications(req, res) {
  const { page, limit } = req.valid.query;
  const list = await paginate({ select: 'id, type, title, body, link, read_at, created_at', from: 'notifications', where: [['user_id = ?', req.user.id], ["channel = 'in_app'"]], order: 'id DESC', page, limit });
  const { unread } = await one("SELECT COUNT(*) AS unread FROM notifications WHERE user_id = ? AND channel = 'in_app' AND read_at IS NULL", [req.user.id]);
  res.json({ ...list, unread });
}
export async function readNotifications(req, res) {
  await query("UPDATE notifications SET read_at = UTC_TIMESTAMP() WHERE user_id = ? AND channel = 'in_app' AND read_at IS NULL", [req.user.id]);
  res.status(204).end();
}
export async function listScans(req, res) {
  const { page, limit, vehicle_id: vehicleId } = req.valid.query;
  res.json(await paginate({
    select: 'l.id, l.result, l.device, l.created_at, v.registration_number, q.reference',
    from: 'scan_logs l JOIN vehicles v ON v.id = l.vehicle_id JOIN qr_codes q ON q.id = l.qr_code_id',
    where: [['l.user_id = ?', req.user.id], ...(vehicleId ? [['l.vehicle_id = ?', vehicleId]] : [])], order: 'l.id DESC', page, limit }));
}

// ── Courier ──
export async function listCourier(req, res) {
  const items = await query(`SELECT ${COURIER} FROM ${COURIER_FROM} WHERE c.user_id = ? ORDER BY c.id DESC LIMIT 100`, [req.user.id]);
  const events = items.length ? await query('SELECT courier_order_id, status, note, created_at FROM courier_events WHERE courier_order_id IN (?) ORDER BY id', [items.map((i) => i.id)]) : [];
  res.json({ items: items.map((i) => ({ ...i, events: events.filter((e) => e.courier_order_id === i.id) })) });
}
export async function getCourier(req, res) {
  const order = await one(`SELECT ${COURIER} FROM ${COURIER_FROM} WHERE c.id = ? AND c.user_id = ?`, [req.valid.params.id, req.user.id]);
  if (!order) throw notFound('Courier order');
  res.json({ order: { ...order, events: await query('SELECT status, note, created_at FROM courier_events WHERE courier_order_id = ? ORDER BY id', [order.id]) } });
}
/** Repairs a missing card order for an active QR. Returns the existing one if there is one. */
export async function createCourier(req, res) {
  const id = await transaction(async (db) => {
    const vehicle = await one('SELECT * FROM vehicles WHERE id = ? AND user_id = ? AND deleted_at IS NULL FOR UPDATE', [req.valid.body.vehicle_id, req.user.id], db);
    if (!vehicle) throw notFound('Vehicle');
    const qr = await qrModel.currentForVehicle(vehicle.id, db);
    if (!qr) throw badRequest('This vehicle has no QR code yet.', 'QR_REQUIRED');
    await requireLive(vehicle.id, 'Renew the subscription to order a card.', db);
    const orderId = await ensureCourierOrder(db, vehicle, qr);
    await record({ ...byUser(req), action: 'courier.requested', entityType: 'courier', entityId: orderId }, db);
    return orderId;
  });
  res.status(201).json({ order: await one(`SELECT ${COURIER} FROM ${COURIER_FROM} WHERE c.id = ?`, [id]) });
}

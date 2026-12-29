import { integrations } from '../config/env.js';
import { one, query, transaction } from '../config/db.js';
import { can, COOKIE, permissionsOf } from '../middleware/auth.js';
import * as account from '../services/accountService.js';
import { byAdmin, record } from '../services/activityService.js';
import { cardPdf } from '../services/cardService.js';
import * as contact from '../services/contactService.js';
import * as courier from '../services/courierService.js';
import { sendImage } from '../services/imageService.js';
import * as payments from '../services/paymentService.js';
import * as qrs from '../services/qrService.js';
import { REPORTS, runReport, toCsv, toXlsx } from '../services/reportService.js';
import { cookieOptions, createSession, deleteAllSessions, deleteSession } from '../services/sessionService.js';
import { clearSettingsCache, getSettings, saveSettings, SETTINGS } from '../services/settingsService.js';
import * as subs from '../services/subscriptionService.js';
import * as vehicles from '../services/vehicleService.js';
import { istDayEnd, istDayStart } from '../utils/dates.js';
import { AppError, notFound } from '../utils/errors.js';
import { like, paginate } from '../utils/pagination.js';
import { withPrice } from '../utils/pricing.js';

// ── Account ──
const present = (a) => ({ id: a.id, full_name: a.full_name, email: a.email, role: a.role, permissions: permissionsOf(a.role) });
export async function login(req, res) {
  const { email, password } = req.valid.body;
  const admin = await one('SELECT * FROM admin_users WHERE email = ?', [email]);
  await account.authenticate('admin_users', admin, password);
  const { token, cookie } = await createSession('admin', admin.id, req);
  await record({ actorType: 'admin', actorId: admin.id, action: 'admin.login', entityType: 'admin', entityId: admin.id, ip: req.ip });
  res.cookie(COOKIE.admin, token, cookie).json({ admin: present(admin) });
}
export async function logout(req, res) {
  await deleteSession(req.sessionId);
  res.clearCookie(COOKIE.admin, cookieOptions).status(204).end();
}
export const me = (req, res) => res.json({ admin: present(req.admin) });
export async function updateMe(req, res) {
  await query('UPDATE admin_users SET full_name = ? WHERE id = ?', [req.valid.body.full_name, req.admin.id]);
  res.json({ admin: present({ ...req.admin, ...req.valid.body }) });
}
export async function changePassword(req, res) {
  await account.changePassword('admin', req.admin.id, req.valid.body.current_password, req.valid.body.new_password, req.sessionId);
  await record({ ...byAdmin(req), action: 'admin.password_changed', entityType: 'admin', entityId: req.admin.id });
  res.json({ message: 'Password changed. Other devices were signed out.' });
}

// ── Overview ──
const ACTIVITY = `a.id, a.actor_type, a.actor_id, a.action, a.entity_type, a.entity_id, a.metadata, a.created_at, COALESCE(u.full_name, ad.full_name) AS actor_name`;
const ACTIVITY_FROM = `activity_logs a LEFT JOIN users u ON a.actor_type = 'user' AND u.id = a.actor_id LEFT JOIN admin_users ad ON a.actor_type = 'admin' AND ad.id = a.actor_id`;
const NEVER_SUBSCRIBED = 'NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id AND s.starts_at IS NOT NULL)';
export async function overview(req, res) {
  const money = can(req.admin, 'payments.read');
  const [totals, revenue, activity, plans] = await Promise.all([
    one(`SELECT (SELECT COUNT(*) FROM users) AS users,
      (SELECT COUNT(*) FROM vehicles WHERE deleted_at IS NULL) AS vehicles,
      (SELECT COUNT(*) FROM qr_codes WHERE status = 'active') AS active_qr,
      (SELECT COUNT(*) FROM qr_codes WHERE status IN ('inactive','suspended','expired')) AS inactive_qr,
      (SELECT COUNT(*) FROM subscriptions WHERE status = 'active' AND expires_at > UTC_TIMESTAMP()) AS active_subscriptions,
      (SELECT COUNT(*) FROM subscriptions WHERE status = 'expired' OR (status = 'active' AND expires_at <= UTC_TIMESTAMP())) AS expired_subscriptions,
      (SELECT COUNT(*) FROM users u WHERE ${NEVER_SUBSCRIBED}) AS users_without_subscription,
      (SELECT COUNT(*) FROM courier_orders WHERE status IN ('pending','processing','printed')) AS pending_courier,
      (SELECT COUNT(*) FROM contact_requests WHERE status IN ('pending','notified')) AS open_requests,
      (SELECT COUNT(*) FROM payments WHERE needs_review = 1) AS payments_to_review`),
    money ? query(`SELECT DATE_FORMAT(paid_at + INTERVAL 330 MINUTE, '%Y-%m') AS month, SUM(CAST(amount_paise AS SIGNED) - refunded_paise) AS net_paise, COUNT(*) AS payments
        FROM payments WHERE paid_at IS NOT NULL GROUP BY month ORDER BY month DESC LIMIT 12`) : [],
    query(`SELECT ${ACTIVITY} FROM ${ACTIVITY_FROM} WHERE a.action NOT IN ('user.login','admin.login') ORDER BY a.id DESC LIMIT 12`),
    one('SELECT COUNT(*) AS active FROM subscription_plans WHERE is_active = 1'),
  ]);
  const total = money ? await one("SELECT COALESCE(SUM(IF(paid_at IS NOT NULL, CAST(amount_paise AS SIGNED) - refunded_paise, 0)), 0) AS net, COUNT(paid_at) AS paid, COALESCE(SUM(status = 'failed'), 0) AS failed FROM payments") : null;
  res.json({
    totals: { ...totals, ...(money && { revenue_paise: Number(total.net), payments_successful: total.paid, payments_failed: Number(total.failed) }) },
    revenue: revenue.reverse().map((r) => ({ ...r, net_paise: Number(r.net_paise) })),
    activity,
    setup: { plan: plans.active > 0, razorpay: integrations.razorpay, webhook: integrations.razorpayWebhook, email: integrations.email, sms_or_whatsapp: integrations.sms || integrations.whatsapp },
  });
}
export async function listActivity(req, res) {
  const { page, limit, q } = req.valid.query;
  res.json(await paginate({ select: ACTIVITY, from: ACTIVITY_FROM, where: q ? [['a.action LIKE ?', like(q)]] : [], order: 'a.id DESC', page, limit }));
}

/** Shared list handler: each module supplies its columns, search and filters. */
const lister = ({ select, from, search = [], status, date, user, vehicle, order }) => async (req, res) => {
  const f = req.valid.query;
  const where = [];
  if (f.q && search.length) where.push([search.map((s) => `${s} LIKE ?`).join(' OR '), ...search.map(() => like(f.q))]);
  if (f.status) where.push(typeof status === 'function' ? status(f.status) : [`${status} = ?`, f.status]);
  if (f.from && date) where.push([`${date} >= ?`, istDayStart(f.from)]);
  if (f.to && date) where.push([`${date} < ?`, istDayEnd(f.to)]);
  if (f.user_id && user) where.push([`${user} = ?`, f.user_id]);
  if (f.vehicle_id && vehicle) where.push([`${vehicle} = ?`, f.vehicle_id]);
  res.json(await paginate({ select, from, where, order, page: f.page, limit: f.limit }));
};

// ── Users ──
export const listUsers = lister({
  select: 'u.id, u.full_name, u.email, u.mobile, u.city, u.state, u.status, u.created_at, u.last_login_at, (SELECT COUNT(*) FROM vehicles v WHERE v.user_id = u.id AND v.deleted_at IS NULL) AS vehicles, (SELECT COUNT(*) FROM subscriptions s WHERE s.user_id = u.id AND s.status = \'active\' AND s.expires_at > UTC_TIMESTAMP()) AS active_subscriptions',
  from: 'users u', search: ['u.full_name', 'u.email', 'u.mobile'], status: (s) => (s === 'no_subscription' ? [NEVER_SUBSCRIBED] : ['u.status = ?', s]), date: 'u.created_at', order: 'u.id DESC',
});
async function fullUser(id) {
  const user = await one(`SELECT id, full_name, display_name, email, email_verified_at, mobile, alt_mobile, address_line, city, state, pincode, status, name_visibility, call_mode, last_login_at, created_at FROM users WHERE id = ?`, [id]);
  if (!user) throw notFound('User');
  return user;
}
export async function getUser(req, res) {
  const { id } = req.valid.params;
  const user = await fullUser(id);
  const [items, activity, terms, changes] = await Promise.all([
    query(`SELECT ${vehicles.VEHICLE_SELECT} FROM ${vehicles.VEHICLE_FROM} WHERE v.user_id = ? ORDER BY v.id DESC`, [id]),
    query(`SELECT ${ACTIVITY} FROM ${ACTIVITY_FROM} WHERE (a.actor_type = 'user' AND a.actor_id = ?) OR (a.entity_type = 'user' AND a.entity_id = ?) ORDER BY a.id DESC LIMIT 20`, [id, id]),
    can(req.admin, 'payments.read') ? query(`SELECT p.id, p.purpose, p.status, p.base_paise, p.gst_paise, p.amount_paise, p.refunded_paise, p.paid_at, p.period_start, p.period_end, p.razorpay_order_id, p.razorpay_payment_id, p.created_at, v.registration_number, pl.name AS plan_name
        FROM payments p JOIN vehicles v ON v.id = p.vehicle_id JOIN subscription_plans pl ON pl.id = p.plan_id WHERE p.user_id = ? ORDER BY p.id DESC LIMIT 100`, [id]) : [],
    query(`SELECT a.id, a.action, a.metadata, a.created_at, v.registration_number FROM subscriptions s JOIN vehicles v ON v.id = s.vehicle_id
        JOIN activity_logs a ON a.entity_type = 'subscription' AND a.entity_id = s.id WHERE s.user_id = ? ORDER BY a.id DESC LIMIT 100`, [id]),
  ]);
  await record({ ...byAdmin(req), action: 'user.viewed', entityType: 'user', entityId: id });
  res.json({ user, vehicles: items, activity, subscription_history: { payments: terms, changes } });
}
export async function updateUser(req, res) {
  const { id } = req.valid.params;
  const before = await fullUser(id);
  const f = req.valid.body;
  await query('UPDATE users SET full_name = ?, email = ?, email_verified_at = IF(? = 1, email_verified_at, NULL), mobile = ?, alt_mobile = ?, address_line = ?, city = ?, state = ?, pincode = ? WHERE id = ?',
    [f.full_name, f.email, f.email === before.email ? 1 : 0, f.mobile, f.alt_mobile, f.address_line, f.city, f.state, f.pincode, id]);
  await record({ ...byAdmin(req), action: 'user.updated', entityType: 'user', entityId: id, metadata: { fields: Object.keys(f).filter((k) => f[k] !== before[k]) } });
  res.json({ user: await fullUser(id) });
}
export async function setUserStatus(req, res) {
  const { id } = req.valid.params;
  const { status, reason } = req.valid.body;
  await fullUser(id);
  await query('UPDATE users SET status = ? WHERE id = ?', [status, id]);
  if (status !== 'active') await deleteAllSessions('user', id);
  await record({ ...byAdmin(req), action: `user.${status}`, entityType: 'user', entityId: id, metadata: { reason } });
  res.json({ user: await fullUser(id) });
}

// ── Vehicles ──
export const listVehicles = lister({
  select: `${vehicles.VEHICLE_SELECT}, u.full_name AS owner_name`, from: `${vehicles.VEHICLE_FROM} JOIN users u ON u.id = v.user_id`,
  search: ['v.registration_number', 'u.full_name', 'v.brand', 'v.model'], date: 'v.created_at', user: 'v.user_id', order: 'v.id DESC',
  status: (s) => (s === 'removed' ? ['v.deleted_at IS NOT NULL'] : ['v.status = ? AND v.deleted_at IS NULL', s]),
});
export const getVehicle = async (req, res) => res.json({ vehicle: await vehicles.getVehicle(req.valid.params.id) });
export const updateVehicle = async (req, res) => res.json({ vehicle: await vehicles.editVehicle(req.valid.params.id, req.valid.body, { actor: byAdmin(req) }) });
export const setVehicleStatus = async (req, res) => res.json({ vehicle: await vehicles.setVehicleStatus(req.valid.params.id, req.valid.body.status, { actor: byAdmin(req) }) });
export async function vehicleImage(req, res) {
  sendImage(res, (await one('SELECT image_file FROM vehicles WHERE id = ?', [req.valid.params.id]))?.image_file);
}

// ── QR codes ──
const QR = 'q.id, q.user_id, q.vehicle_id, q.reference, q.status, q.scan_count, q.last_scanned_at, q.replaced_at, q.created_at, v.registration_number, u.full_name AS owner_name, s.status AS subscription_status, s.expires_at';
const QR_FROM = 'qr_codes q JOIN vehicles v ON v.id = q.vehicle_id JOIN users u ON u.id = q.user_id LEFT JOIN subscriptions s ON s.vehicle_id = q.vehicle_id';
export const listQrs = lister({ select: QR, from: QR_FROM, search: ['q.reference', 'v.registration_number', 'u.full_name'], status: 'q.status', date: 'q.created_at', user: 'q.user_id', vehicle: 'q.vehicle_id', order: 'q.id DESC' });
export async function getQr(req, res) {
  const qr = await one(`SELECT ${QR} FROM ${QR_FROM} WHERE q.id = ?`, [req.valid.params.id]);
  if (!qr) throw notFound('QR code');
  res.json({ qr, scans: await query('SELECT id, result, device, created_at FROM scan_logs WHERE qr_code_id = ? ORDER BY id DESC LIMIT 30', [qr.id]) });
}
const presentQr = (id) => one(`SELECT ${QR} FROM ${QR_FROM} WHERE q.id = ?`, [id]);
export async function setQrStatus(req, res) {
  await qrs.setQrStatus(req.valid.params.id, req.valid.body.status, { actor: byAdmin(req), reason: req.valid.body.reason });
  res.json({ qr: await presentQr(req.valid.params.id) });
}
export async function regenerateQr(req, res) {
  const fresh = await qrs.regenerateQr(req.valid.params.id, { actor: byAdmin(req), reason: req.valid.body.reason });
  res.json({ qr: await presentQr(fresh.id) });
}

// ── Plans and subscriptions ──
export async function listPlans(_req, res) {
  const items = await query("SELECT p.*, (SELECT COUNT(*) FROM subscriptions s WHERE s.plan_id = p.id AND s.status = 'active') AS active_subscriptions FROM subscription_plans p ORDER BY p.sort_order, p.id");
  res.json({ items: items.map(withPrice) });
}
const planValues = (b) => [b.code, b.name, b.description, b.price_paise, b.gst_rate_bps, b.duration_days, b.is_active, b.sort_order];
export async function createPlan(req, res) {
  const { insertId } = await query('INSERT INTO subscription_plans (code, name, description, price_paise, gst_rate_bps, duration_days, is_active, sort_order) VALUES (?,?,?,?,?,?,?,?)', planValues(req.valid.body));
  await record({ ...byAdmin(req), action: 'plan.created', entityType: 'plan', entityId: insertId, metadata: { price_paise: req.valid.body.price_paise } });
  res.status(201).json({ plan: await one('SELECT * FROM subscription_plans WHERE id = ?', [insertId]) });
}
export async function updatePlan(req, res) {
  const { id } = req.valid.params;
  const before = await one('SELECT * FROM subscription_plans WHERE id = ?', [id]);
  if (!before) throw notFound('Plan');
  await query('UPDATE subscription_plans SET code = ?, name = ?, description = ?, price_paise = ?, gst_rate_bps = ?, duration_days = ?, is_active = ?, sort_order = ? WHERE id = ?', [...planValues(req.valid.body), id]);
  await record({ ...byAdmin(req), action: 'plan.updated', entityType: 'plan', entityId: id, metadata: { price_from: before.price_paise, price_to: req.valid.body.price_paise } });
  res.json({ plan: await one('SELECT * FROM subscription_plans WHERE id = ?', [id]) });
}
export const listSubscriptions = lister({
  select: 's.id, s.user_id, s.vehicle_id, s.status, s.starts_at, s.expires_at, s.cancelled_at, s.created_at, p.name AS plan_name, v.registration_number, u.full_name AS owner_name',
  from: 'subscriptions s JOIN subscription_plans p ON p.id = s.plan_id JOIN vehicles v ON v.id = s.vehicle_id JOIN users u ON u.id = s.user_id',
  search: ['v.registration_number', 'u.full_name'], date: 's.expires_at', user: 's.user_id', order: 's.id DESC',
  status: (s) => (s === 'expired' ? ["s.status = 'expired' OR (s.status = 'active' AND s.expires_at <= UTC_TIMESTAMP())"] : s === 'active' ? ["s.status = 'active' AND s.expires_at > UTC_TIMESTAMP()"] : ['s.status = ?', s]),
});
export const extendSubscription = async (req, res) => res.json({ subscription: await subs.extendByAdmin(req.valid.params.id, req.valid.body, byAdmin(req)) });
export const suspendSubscription = async (req, res) => res.json({ subscription: await subs.setSuspended(req.valid.params.id, req.valid.body.suspended, req.valid.body.reason, byAdmin(req)) });
export const cancelSubscription = async (req, res) => res.json({ subscription: await payments.cancelSubscription(req.valid.params.id, { actor: byAdmin(req), reason: req.valid.body.reason }) });

// ── Payments ──
export const listPayments = lister({
  select: 'p.*, v.registration_number, u.full_name AS owner_name, pl.name AS plan_name',
  from: 'payments p JOIN vehicles v ON v.id = p.vehicle_id JOIN users u ON u.id = p.user_id JOIN subscription_plans pl ON pl.id = p.plan_id',
  search: ['p.razorpay_order_id', 'p.razorpay_payment_id', 'p.receipt', 'v.registration_number', 'u.full_name'], date: 'p.created_at', user: 'p.user_id', order: 'p.id DESC',
  status: (s) => (s === 'needs_review' ? ['p.needs_review = 1'] : ['p.status = ?', s]),
});
export const refundPayment = async (req, res) => res.json({ payment: await payments.refund(req.valid.params.id, req.valid.body, byAdmin(req)) });
export async function clearReview(req, res) {
  const result = await query('UPDATE payments SET needs_review = 0 WHERE id = ? AND needs_review = 1', [req.valid.params.id]);
  if (!result.affectedRows) throw notFound('Payment to review');
  await record({ ...byAdmin(req), action: 'payment.reviewed', entityType: 'payment', entityId: req.valid.params.id });
  res.json({ message: 'Marked as reviewed.' });
}

// ── Courier ──
export const listCourier = lister({
  select: 'c.*, v.registration_number, q.reference, q.status AS qr_status', from: 'courier_orders c JOIN vehicles v ON v.id = c.vehicle_id JOIN qr_codes q ON q.id = c.qr_code_id',
  search: ['c.customer_name', 'c.tracking_number', 'c.pincode', 'v.registration_number', 'q.reference'], date: 'c.order_date', user: 'c.user_id', order: 'c.id DESC',
  status: (s) => (s === 'open' ? ["c.status IN ('pending','processing','printed')"] : ['c.status = ?', s]),
});
export async function getCourier(req, res) {
  const order = await one('SELECT c.*, v.registration_number, q.reference, q.status AS qr_status FROM courier_orders c JOIN vehicles v ON v.id = c.vehicle_id JOIN qr_codes q ON q.id = c.qr_code_id WHERE c.id = ?', [req.valid.params.id]);
  if (!order) throw notFound('Courier order');
  res.json({ order, events: await query('SELECT status, note, created_at FROM courier_events WHERE courier_order_id = ? ORDER BY id', [order.id]), shiprocket: integrations.shiprocket });
}
export const updateCourier = async (req, res) => res.json({ order: await courier.updateCourierOrder(req.valid.params.id, req.valid.body, byAdmin(req)) });
export const bookCourier = async (req, res) => res.json({ order: await courier.bookWithShiprocket(req.valid.params.id, byAdmin(req)) });
export async function printCards(req, res) {
  const { ids } = req.valid.query;
  const rows = await query("SELECT q.* FROM courier_orders c JOIN qr_codes q ON q.id = c.qr_code_id WHERE c.id IN (?) AND q.status <> 'replaced' ORDER BY c.id", [ids]);
  if (!rows.length) throw notFound('Printable card');
  await record({ ...byAdmin(req), action: 'courier.cards_printed', metadata: { orders: ids } });
  res.set({ 'Cache-Control': 'private, no-store', 'Content-Disposition': 'attachment; filename="qr-cards-print.pdf"' }).type('pdf').send(await cardPdf(rows, { print: true }));
}

// ── Requests, scans, notifications ──
export const listRequests = lister({
  select: 'r.id, r.user_id, r.vehicle_id, r.request_type, r.message, r.scanner_name, r.scanner_phone, r.status, r.owner_reply, r.notified_at, r.acknowledged_at, r.resolved_at, r.cancelled_at, r.created_at, v.registration_number, u.full_name AS owner_name',
  from: 'contact_requests r JOIN vehicles v ON v.id = r.vehicle_id JOIN users u ON u.id = r.user_id',
  search: ['v.registration_number', 'u.full_name', 'r.message'], status: 'r.status', date: 'r.created_at', user: 'r.user_id', vehicle: 'r.vehicle_id', order: 'r.id DESC',
});
export async function requestDeliveries(req, res) {
  res.json({ items: await query('SELECT id, channel, status, attempts, error, sent_at, read_at, created_at FROM notifications WHERE contact_request_id = ? ORDER BY id', [req.valid.params.id]) });
}
export async function updateRequest(req, res) {
  const { id, status } = await contact.updateRequest(req.valid.params.id, { status: req.valid.body.status }, { actor: byAdmin(req) });
  res.json({ request: { id, status } });
}
export const listScans = lister({
  select: 'l.id, l.result, l.device, l.created_at, l.user_id, v.registration_number, q.reference, u.full_name AS owner_name',
  from: 'scan_logs l JOIN vehicles v ON v.id = l.vehicle_id JOIN qr_codes q ON q.id = l.qr_code_id JOIN users u ON u.id = l.user_id',
  search: ['v.registration_number', 'q.reference', 'u.full_name'], status: 'l.result', date: 'l.created_at', user: 'l.user_id', vehicle: 'l.vehicle_id', order: 'l.id DESC',
});
export const listNotifications = lister({
  select: 'n.id, n.user_id, n.channel, n.type, n.title, n.status, n.attempts, n.error, n.sent_at, n.read_at, n.created_at, u.full_name AS owner_name',
  from: 'notifications n JOIN users u ON u.id = n.user_id', search: ['n.title', 'u.full_name'], status: 'n.status', date: 'n.created_at', user: 'n.user_id', order: 'n.id DESC',
});

// ── Reports ──
export async function report(req, res) {
  const { name } = req.params;
  const { format } = req.query;
  if (!Object.hasOwn(REPORTS, name)) throw notFound('Report');
  if (name === 'revenue' && !can(req.admin, 'payments.read')) throw new AppError(403, 'FORBIDDEN', 'You do not have permission to see revenue.');
  if (name === 'courier' && !can(req.admin, 'courier.read')) throw new AppError(403, 'FORBIDDEN', 'You do not have permission to see delivery details.');
  const exporting = format === 'csv' || format === 'xlsx';
  const data = await runReport(name, req.valid.query, exporting ? undefined : 50);
  if (!exporting) return res.json(data);
  await record({ ...byAdmin(req), action: 'report.exported', metadata: { name, format, ...req.valid.query, rows: data.rows.length } });
  const file = `${name}-report-${new Date().toISOString().slice(0, 10)}.${format}`;
  res.set({ 'Content-Disposition': `attachment; filename="${file}"`, 'Cache-Control': 'private, no-store' });
  return format === 'csv' ? res.type('text/csv').send(toCsv(data)) : res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(await toXlsx(data, name));
}

// ── Settings ──
export async function getSettingsPage(_req, res) {
  const values = await getSettings();
  res.json({
    settings: Object.entries(SETTINGS).map(([key, d]) => ({ key, group: d.group, label: d.label, type: typeof d.default, value: values[key] })),
    integrations,
  });
}
export async function updateSettings(req, res) {
  const changes = {};
  const fields = {};
  for (const [key, value] of Object.entries(req.body ?? {})) {
    if (!Object.hasOwn(SETTINGS, key)) throw new AppError(422, 'VALIDATION_FAILED', `Unknown setting: ${key.slice(0, 60)}`);
    const parsed = SETTINGS[key].schema.safeParse(value);
    if (parsed.success) changes[key] = parsed.data;
    else fields[key] = parsed.error.issues[0].message;
  }
  if (Object.keys(fields).length) throw new AppError(422, 'VALIDATION_FAILED', 'Check the highlighted settings.', { fields });
  await transaction(async (db) => {
    await saveSettings(changes, req.admin.id, db);
    await record({ ...byAdmin(req), action: 'settings.updated', entityType: 'settings', metadata: changes }, db);
  });
  clearSettingsCache();
  return getSettingsPage(req, res);
}

import writeXlsx from 'write-excel-file/node';
import { query } from '../config/db.js';
import { formatDateTime, istDayEnd, istDayStart } from '../utils/dates.js';

const MAX_ROWS = 50_000;
const date = (key, title) => ({ key, title, value: (r) => formatDateTime(r[key]) });
const money = (key, title) => ({ key, title, value: (r) => r[key] / 100, numeric: true });
const col = (key, title, numeric = false) => ({ key, title, value: (r) => r[key], numeric });

/** Residential addresses are left out on purpose; only the courier report carries delivery details. */
export const REPORTS = {
  users: {
    sql: `SELECT u.id, u.full_name, u.email, u.mobile, u.city, u.state, u.status, u.created_at,
            (SELECT COUNT(*) FROM vehicles v WHERE v.user_id = u.id AND v.deleted_at IS NULL) AS vehicles FROM users u`,
    date: 'u.created_at', order: 'u.id',
    columns: [col('id', 'User ID', true), col('full_name', 'Name'), col('email', 'Email'), col('mobile', 'Mobile'), col('city', 'City'), col('state', 'State'), col('vehicles', 'Vehicles', true), col('status', 'Status'), date('created_at', 'Registered (IST)')],
  },
  vehicles: {
    sql: `SELECT v.id, v.registration_number, v.vehicle_type, v.brand, v.model, v.colour, IF(v.deleted_at IS NULL, v.status, 'removed') AS status, u.full_name, s.status AS subscription, s.expires_at, q.status AS qr, v.created_at
            FROM vehicles v JOIN users u ON u.id = v.user_id LEFT JOIN subscriptions s ON s.vehicle_id = v.id LEFT JOIN qr_codes q ON q.current_vehicle_id = v.id`,
    date: 'v.created_at', order: 'v.id',
    columns: [col('id', 'Vehicle ID', true), col('registration_number', 'Registration'), col('vehicle_type', 'Type'), col('brand', 'Brand'), col('model', 'Model'), col('colour', 'Colour'), col('full_name', 'Owner'), col('status', 'Status'), col('subscription', 'Subscription'), date('expires_at', 'Expires (IST)'), col('qr', 'QR status'), date('created_at', 'Added (IST)')],
  },
  subscriptions: {
    sql: `SELECT s.id, v.registration_number, u.full_name, p.name AS plan, s.status, s.starts_at, s.expires_at, s.created_at
            FROM subscriptions s JOIN vehicles v ON v.id = s.vehicle_id JOIN users u ON u.id = s.user_id JOIN subscription_plans p ON p.id = s.plan_id`,
    date: 's.created_at', order: 's.id',
    columns: [col('id', 'Subscription ID', true), col('registration_number', 'Registration'), col('full_name', 'Owner'), col('plan', 'Plan'), col('status', 'Status'), date('starts_at', 'Started (IST)'), date('expires_at', 'Expires (IST)')],
  },
  revenue: {
    sql: `SELECT p.id, p.paid_at, v.registration_number, u.full_name, pl.name AS plan, p.purpose, p.base_paise, p.gst_paise, p.amount_paise, p.refunded_paise, CAST(p.amount_paise AS SIGNED) - p.refunded_paise AS net_paise, p.method, p.status, p.razorpay_order_id, p.razorpay_payment_id
            FROM payments p JOIN vehicles v ON v.id = p.vehicle_id JOIN users u ON u.id = p.user_id JOIN subscription_plans pl ON pl.id = p.plan_id`,
    where: 'p.paid_at IS NOT NULL', date: 'p.paid_at', order: 'p.paid_at',
    columns: [col('id', 'Payment ID', true), date('paid_at', 'Paid (IST)'), col('registration_number', 'Registration'), col('full_name', 'Customer'), col('plan', 'Plan'), col('purpose', 'Type'), money('base_paise', 'Base (INR)'), money('gst_paise', 'GST (INR)'), money('amount_paise', 'Total (INR)'), money('refunded_paise', 'Refunded (INR)'), money('net_paise', 'Net (INR)'), col('method', 'Method'), col('status', 'Status'), col('razorpay_order_id', 'Razorpay order'), col('razorpay_payment_id', 'Razorpay payment')],
  },
  courier: {
    sql: `SELECT c.id, c.order_date, c.customer_name, c.phone, c.address_line, c.city, c.state, c.pincode, v.registration_number, q.reference, c.courier_partner, c.tracking_number, c.status, c.dispatched_at, c.delivered_at
            FROM courier_orders c JOIN vehicles v ON v.id = c.vehicle_id JOIN qr_codes q ON q.id = c.qr_code_id`,
    date: 'c.order_date', order: 'c.id',
    columns: [col('id', 'Order ID', true), date('order_date', 'Ordered (IST)'), col('customer_name', 'Customer'), col('phone', 'Phone'), col('address_line', 'Address'), col('city', 'City'), col('state', 'State'), col('pincode', 'Pincode'), col('registration_number', 'Registration'), col('reference', 'Card reference'), col('courier_partner', 'Courier'), col('tracking_number', 'Tracking'), col('status', 'Status'), date('dispatched_at', 'Dispatched (IST)'), date('delivered_at', 'Delivered (IST)')],
  },
};

export async function runReport(name, { from, to }, limit = MAX_ROWS) {
  const def = REPORTS[name];
  const where = [def.where ?? '1 = 1'];
  const params = [];
  if (from) { where.push(`${def.date} >= ?`); params.push(istDayStart(from)); }
  if (to) { where.push(`${def.date} < ?`); params.push(istDayEnd(to)); }
  const rows = await query(`${def.sql} WHERE ${where.join(' AND ')} ORDER BY ${def.order} LIMIT ?`, [...params, limit + 1]);
  return {
    columns: def.columns.map(({ title, numeric }) => ({ title, numeric })),
    rows: rows.slice(0, limit).map((r) => def.columns.map((c) => c.value(r) ?? '')),
    truncated: rows.length > limit,
  };
}

// Text starting with these characters would run as a formula when the file is opened in Excel.
const defuse = (v) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
const csvCell = (v) => { const s = String(defuse(v)); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const toCsv = ({ columns, rows }) => `\uFEFF${[columns.map((c) => c.title), ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')}`;

export function toXlsx({ columns, rows }, sheet) {
  const header = columns.map((c) => ({ value: c.title, fontWeight: 'bold' }));
  const body = rows.map((r) => r.map((v, i) => (columns[i].numeric && v !== '' ? { type: Number, value: Number(v) } : { type: String, value: String(v) })));
  return writeXlsx([header, ...body], { sheet, columns: columns.map((c) => ({ width: Math.max(12, c.title.length + 4) })) }).toBuffer();
}

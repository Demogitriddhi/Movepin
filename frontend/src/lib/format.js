const zone = 'Asia/Kolkata';
const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: zone });
const dateTimeFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: zone });
export const date = (v) => (v ? dateFormat.format(new Date(v)) : 'Not yet');
export const dateTime = (v) => (v ? dateTimeFormat.format(new Date(v)) : 'Not yet');
const timeFormat = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: zone });
const monthFormat = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: zone });
export const time = (v) => timeFormat.format(new Date(v));
export const month = (v) => monthFormat.format(new Date(v));
export const rupees = (paise) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(paise / 100);
export const number = (v) => new Intl.NumberFormat('en-IN').format(v ?? 0);
export const daysLeft = (v) => Math.ceil((new Date(v) - Date.now()) / 86_400_000);
export const plural = (n, word) => `${number(n)} ${word}${Number(n) === 1 ? '' : 's'}`;
export const term = (days) => (days === 365 ? 'year' : days % 365 ? plural(days, 'day') : plural(days / 365, 'year'));
export const percent = (bps) => `${bps / 100}%`;
/** True only while a paid term is running. For display: the server makes its own check. */
export const covered = (v) => v.subscription_status === 'active' && new Date(v.expires_at) > new Date();

export function ago(v) {
  const minutes = Math.floor((Date.now() - new Date(v)) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ago`;
  if (minutes < 10_080) return `${plural(Math.floor(minutes / 1440), 'day')} ago`;
  return date(v);
}

/** MH12AB1234 → MH 12 AB 1234, spaced the way it is painted on the vehicle. */
export function plate(value = '') {
  const m = /^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/.exec(value) ?? /^(\d{2})(BH)(\d{4})([A-Z]{1,2})$/.exec(value);
  return m ? m.slice(1).filter(Boolean).join(' ') : value;
}

const LABELS = { suv: 'SUV', in_transit: 'In transit', refund_pending: 'Refund in progress', partially_refunded: 'Partly refunded', move_vehicle: 'Move vehicle', callback: 'Call back', new: 'New', upi: 'UPI', needs_review: 'Needs review', qr: 'QR', sms: 'SMS', whatsapp: 'WhatsApp', in_app: 'In-app' };
export const label = (v) => (v ? LABELS[v] ?? v.charAt(0).toUpperCase() + v.slice(1).replaceAll('_', ' ') : '');
export const VEHICLE_TYPES = ['bike', 'scooter', 'car', 'suv', 'truck', 'other'];

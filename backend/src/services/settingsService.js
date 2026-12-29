import { z } from 'zod';
import { query } from '../config/db.js';

/** Every setting: its default, validation and group. Unknown keys are rejected. */
export const SETTINGS = {
  'website.brand_name': { group: 'website', label: 'Brand name', schema: z.string().trim().min(2).max(40), default: 'ParkNudge' },
  'website.tagline': { group: 'website', label: 'Tagline', schema: z.string().trim().max(120), default: 'Reach the owner. Keep the number private.' },
  'website.support_email': { group: 'website', label: 'Support email', schema: z.string().trim().toLowerCase().max(190).refine((v) => !v || z.email().safeParse(v).success, 'Enter a valid email address'), default: '' },
  'website.support_phone': { group: 'website', label: 'Support phone', schema: z.string().trim().max(20).refine((v) => !v || /^\+?\d[\d\s-]{5,}$/.test(v), 'Enter a valid phone number'), default: '' },
  'payments.enabled': { group: 'payments', label: 'Accept new payments', schema: z.boolean(), default: true },
  'payments.refunds_enabled': { group: 'payments', label: 'Allow refunds from the admin panel', schema: z.boolean(), default: true },
  'notifications.email_enabled': { group: 'notifications', label: 'Email alerts', schema: z.boolean(), default: true },
  'notifications.sms_enabled': { group: 'notifications', label: 'SMS alerts', schema: z.boolean(), default: true },
  'notifications.whatsapp_enabled': { group: 'notifications', label: 'WhatsApp alerts', schema: z.boolean(), default: true },
  'notifications.scan_alerts': { group: 'notifications', label: 'Show an in-app alert for each scan', schema: z.boolean(), default: true },
  'contact.max_per_sender_10min': { group: 'contact', label: 'Requests per sender per vehicle (10 min)', schema: z.number().int().min(1).max(20), default: 3 },
  'contact.max_per_qr_hour': { group: 'contact', label: 'Requests per vehicle per hour', schema: z.number().int().min(1).max(200), default: 15 },
  'qr.max_regenerations_per_year': { group: 'qr', label: 'QR replacements an owner can make per year', schema: z.number().int().min(0).max(50), default: 2 },
  'courier.reprint_on_regenerate': { group: 'qr', label: 'Send a new card when a QR is replaced', schema: z.boolean(), default: true },
  'privacy.retention_days': { group: 'contact', label: 'Days to keep sender details', schema: z.number().int().min(30).max(1095), default: 180 },
};

let cache = null;
let cachedAt = 0;

export async function getSettings() {
  if (cache && Date.now() - cachedAt < 15_000) return cache;
  const values = Object.fromEntries(Object.entries(SETTINGS).map(([k, d]) => [k, d.default]));
  for (const row of await query('SELECT setting_key, setting_value FROM system_settings')) {
    if (row.setting_key in values) values[row.setting_key] = JSON.parse(row.setting_value);
  }
  cache = values;
  cachedAt = Date.now();
  return values;
}

export async function saveSettings(changes, adminId, db) {
  for (const [key, value] of Object.entries(changes)) {
    await query(
      'INSERT INTO system_settings (setting_key, setting_value, updated_by) VALUES (?,?,?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)',
      [key, JSON.stringify(value), adminId],
      db,
    );
  }
}
export const clearSettingsCache = () => { cache = null; };

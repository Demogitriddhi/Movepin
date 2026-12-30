import { query } from '../config/db.js';
import { integrations } from '../config/env.js';
import { STATES } from '../config/constants.js';
import * as contact from '../services/contactService.js';
import * as payments from '../services/paymentService.js';
import { webhookSignatureValid } from '../services/razorpayService.js';
import { getSettings } from '../services/settingsService.js';
import { sha256 } from '../utils/crypto.js';
import { badRequest } from '../utils/errors.js';
import { withPrice } from '../utils/pricing.js';

export async function config(_req, res) {
  const s = await getSettings();
  res.json({
    brand_name: s['website.brand_name'], tagline: s['website.tagline'], support_email: s['website.support_email'], support_phone: s['website.support_phone'],
    payments_ready: s['payments.enabled'] && integrations.razorpay, states: STATES,
  });
}
export async function plans(_req, res) {
  const items = await query('SELECT id, code, name, description, price_paise, gst_rate_bps, currency, duration_days FROM subscription_plans WHERE is_active = 1 ORDER BY sort_order, price_paise');
  res.json({ items: items.map(withPrice) });
}

export const states = async (_req, res) => res.json({ items: await query('SELECT id, name FROM states ORDER BY name') });
export const cities = async (req, res) => res.json({ items: await query('SELECT id, name FROM cities WHERE state_id = ? ORDER BY name', [req.valid.params.id]) });

const noStore = (res) => res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
export const scan = async (req, res) => { noStore(res); res.json(await contact.viewScan(req.valid.params.token, req)); };
export const createRequest = async (req, res) => res.status(201).json(await contact.createRequest(req.valid.params.token, req.valid.body, req));
export const call = async (req, res) => { noStore(res); res.json(await contact.callOwner(req.valid.params.token, req.valid.body, req)); };
export const requestStatus = async (req, res) => { noStore(res); res.json({ request: await contact.requestStatus(req.valid.params.token) }); };
export const cancelRequest = async (req, res) => res.json({ request: await contact.cancelRequest(req.valid.params.token) });

/** Needs the raw body: the signature covers the exact bytes Razorpay sent. */
export async function webhook(req, res) {
  if (!Buffer.isBuffer(req.body) || !webhookSignatureValid(req.body, req.get('x-razorpay-signature'))) throw badRequest('Invalid webhook signature.', 'INVALID_SIGNATURE');
  const event = JSON.parse(req.body.toString('utf8'));
  const id = req.get('x-razorpay-event-id')?.slice(0, 80) || sha256(req.body);
  res.json({ status: await payments.handleWebhook(id, event) });
}

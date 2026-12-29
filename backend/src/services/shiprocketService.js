import { env, integrations } from '../config/env.js';
import { requestJson } from '../utils/http.js';
import { AppError, unavailable } from '../utils/errors.js';

const BASE = 'https://apiv2.shiprocket.in/v1/external';
let session = { token: null, until: 0 };

async function call(path, options = {}) {
  if (!integrations.shiprocket) throw unavailable('Shiprocket is not configured.', 'COURIER_NOT_CONFIGURED');
  if (Date.now() > session.until) {
    const { token } = await requestJson(`${BASE}/auth/login`, { method: 'POST', body: { email: env.SHIPROCKET_EMAIL, password: env.SHIPROCKET_PASSWORD } });
    session = { token, until: Date.now() + 8 * 86_400_000 };
  }
  try {
    return await requestJson(`${BASE}${path}`, { ...options, headers: { Authorization: `Bearer ${session.token}` } });
  } catch (error) {
    if (error.status === 401) session.until = 0;
    throw new AppError(502, 'COURIER_ERROR', `Shiprocket: ${error.message}`);
  }
}

/** Creates the shipment and assigns a tracking number (AWB). */
export async function book(order, email) {
  const [first, ...rest] = order.customer_name.split(' ');
  const created = await call('/orders/create/adhoc', {
    method: 'POST',
    body: {
      order_id: `PN-CARD-${order.id}`,
      order_date: order.order_date.toISOString().slice(0, 16).replace('T', ' '),
      pickup_location: env.SHIPROCKET_PICKUP_LOCATION,
      billing_customer_name: first,
      billing_last_name: rest.join(' '),
      billing_address: order.address_line,
      billing_city: order.city,
      billing_pincode: order.pincode,
      billing_state: order.state,
      billing_country: 'India',
      billing_email: email,
      billing_phone: order.phone,
      shipping_is_billing: true,
      order_items: [{ name: 'Vehicle QR card', sku: 'QR-CARD', units: 1, selling_price: 1 }],
      payment_method: 'Prepaid',
      sub_total: 1,
      length: 20, breadth: 14, height: 1, weight: 0.05,
    },
  });
  const assigned = await call('/courier/assign/awb', { method: 'POST', body: { shipment_id: created.shipment_id } });
  const awb = assigned?.response?.data;
  if (!awb?.awb_code) throw new AppError(502, 'COURIER_ERROR', 'Shiprocket accepted the order but did not assign a tracking number. Check your Shiprocket dashboard.');
  return {
    courier_partner: awb.courier_name ?? 'Shiprocket',
    tracking_number: awb.awb_code,
    tracking_url: `https://shiprocket.co/tracking/${encodeURIComponent(awb.awb_code)}`,
    provider_order_id: String(created.order_id),
  };
}

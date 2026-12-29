import { env, integrations } from '../config/env.js';
import { hmacHex, safeEqual } from '../utils/crypto.js';
import { basicAuth, requestJson } from '../utils/http.js';
import { unavailable } from '../utils/errors.js';

const call = (path, options = {}) => {
  if (!integrations.razorpay) throw unavailable('Online payments are not set up yet. Please contact support.', 'PAYMENTS_NOT_CONFIGURED');
  return requestJson(`${env.RAZORPAY_API_BASE}${path}`, { ...options, headers: { Authorization: basicAuth(env.RAZORPAY_KEY_ID, env.RAZORPAY_KEY_SECRET) } });
};

export const createOrder = ({ amount, currency, receipt, notes }) => call('/orders', { method: 'POST', body: { amount, currency, receipt, notes } });
export const fetchPayment = (id) => call(`/payments/${encodeURIComponent(id)}`);
export const fetchOrderPayments = async (orderId) => (await call(`/orders/${encodeURIComponent(orderId)}/payments`)).items ?? [];
export const capturePayment = (id, amount, currency) => call(`/payments/${encodeURIComponent(id)}/capture`, { method: 'POST', body: { amount, currency } });
export const refundPayment = (id, amount, receipt) => call(`/payments/${encodeURIComponent(id)}/refund`, { method: 'POST', body: { amount, receipt } });

export const checkoutSignatureValid = (orderId, paymentId, signature) =>
  safeEqual(hmacHex(env.RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`), signature);

export const webhookSignatureValid = (rawBody, signature) =>
  Boolean(env.RAZORPAY_WEBHOOK_SECRET && signature) && safeEqual(hmacHex(env.RAZORPAY_WEBHOOK_SECRET, rawBody), signature);

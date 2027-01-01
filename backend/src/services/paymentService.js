import { env } from '../config/env.js';
import { one, query, transaction } from '../config/db.js';
import * as razorpay from './razorpayService.js';
import { ensureQr } from './qrService.js';
import { createCourierOrder } from './courierService.js';
import { deliverQueued, notify } from './notificationService.js';
import { getSettings } from './settingsService.js';
import { record, SYSTEM } from './activityService.js';
import { randomToken } from '../utils/crypto.js';
import { addDays, formatDate, rupees } from '../utils/dates.js';
import { priceOf } from '../utils/pricing.js';
import { AppError, badRequest, conflict, notFound, unavailable } from '../utils/errors.js';
import { log } from '../utils/logger.js';

const SETTLED = ['paid', 'refund_pending', 'partially_refunded', 'refunded'];

/** Starts a payment. The amount always comes from the plan in the database, never from the client. */
export async function startPayment({ user, vehicleId, planId, ip }) {
  if (!(await getSettings())['payments.enabled']) throw unavailable('New payments are paused at the moment. Please try again later.', 'PAYMENTS_DISABLED');
  const plan = await one('SELECT * FROM subscription_plans WHERE id = ? AND is_active = 1', [planId]);
  if (!plan) throw notFound('Plan');
  const price = priceOf(plan);

  const payment = await transaction(async (db) => {
    const vehicle = await one('SELECT * FROM vehicles WHERE id = ? AND user_id = ? AND deleted_at IS NULL FOR UPDATE', [vehicleId, user.id], db);
    if (!vehicle) throw notFound('Vehicle');
    let subscription = await one('SELECT * FROM subscriptions WHERE vehicle_id = ? FOR UPDATE', [vehicleId], db);
    if (subscription?.status === 'suspended') throw conflict('This subscription is suspended. Please contact support.', 'SUBSCRIPTION_SUSPENDED');
    if (subscription?.status === 'active' && subscription.expires_at > addDays(new Date(), 365)) {
      throw conflict('This vehicle is already covered for more than a year.', 'ALREADY_COVERED');
    }
    // A double click or a reopened checkout reuses the same unpaid order.
    const open = await one(
      `SELECT * FROM payments WHERE vehicle_id = ? AND plan_id = ? AND base_paise = ? AND gst_paise = ? AND duration_days = ? AND status IN ('pending','failed','cancelled')
        AND razorpay_order_id IS NOT NULL AND created_at > UTC_TIMESTAMP() - INTERVAL 30 MINUTE ORDER BY id DESC LIMIT 1`,
      [vehicleId, plan.id, price.base_paise, price.gst_paise, plan.duration_days], db);
    if (open) {
      if (open.status !== 'pending') await query("UPDATE payments SET status = 'pending', error_code = NULL, error_description = NULL WHERE id = ?", [open.id], db);
      return open;
    }
    if (!subscription) {
      const { insertId } = await query('INSERT INTO subscriptions (user_id, vehicle_id, plan_id) VALUES (?,?,?)', [user.id, vehicleId, plan.id], db);
      subscription = { id: insertId };
    }
    const { insertId } = await query(
      'INSERT INTO payments (user_id, vehicle_id, subscription_id, plan_id, purpose, receipt, amount_paise, base_paise, gst_rate_bps, gst_paise, currency, duration_days) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      [user.id, vehicleId, subscription.id, plan.id, subscription.starts_at ? 'renewal' : 'new', `pn_${randomToken(12)}`, price.total_paise, price.base_paise, price.gst_rate_bps, price.gst_paise, plan.currency, plan.duration_days], db);
    return one('SELECT * FROM payments WHERE id = ?', [insertId], db);
  });

  if (!payment.razorpay_order_id) {
    try {
      const order = await razorpay.createOrder({ amount: payment.amount_paise, currency: payment.currency, receipt: payment.receipt, notes: { payment_ref: String(payment.id) } });
      payment.razorpay_order_id = order.id;
      await query('UPDATE payments SET razorpay_order_id = ? WHERE id = ?', [order.id, payment.id]);
      await record({ actorType: 'user', actorId: user.id, ip, action: 'payment.started', entityType: 'payment', entityId: payment.id });
    } catch (error) {
      await query("UPDATE payments SET status = 'failed', error_description = ? WHERE id = ?", [String(error.message).slice(0, 300), payment.id]);
      if (error instanceof AppError) throw error;
      log.error('razorpay order failed', { error });
      throw new AppError(502, 'PAYMENT_PROVIDER_ERROR', 'We could not reach the payment provider. You have not been charged. Please try again.');
    }
  }
  return {
    payment_id: payment.id,
    key_id: env.RAZORPAY_KEY_ID,
    order_id: payment.razorpay_order_id,
    amount: payment.amount_paise,
    base_paise: payment.base_paise,
    gst_paise: payment.gst_paise,
    currency: payment.currency,
    description: `${plan.name} (${plan.duration_days} days, GST included)`,
    prefill: { name: user.full_name, email: user.email, contact: `+91${user.mobile}` },
  };
}

/**
 * The only place a payment becomes "paid". Called by checkout verification, the webhook and the
 * reconciliation job; the row lock makes it run exactly once however many of them arrive.
 * `remote` must come from Razorpay (API response or signed webhook), never from the browser.
 */
export async function settlePayment(remote) {
  const outcome = await transaction(async (db) => {
    const payment = await one('SELECT * FROM payments WHERE razorpay_order_id = ? FOR UPDATE', [remote.order_id], db);
    if (!payment) return { unknown: true };
    if (SETTLED.includes(payment.status)) {
      if (payment.razorpay_payment_id !== remote.id) {
        await query('UPDATE payments SET needs_review = 1, review_note = ? WHERE id = ?', [`Second payment ${remote.id} captured for the same order`, payment.id], db);
      }
      return { payment, already: true };
    }
    if (remote.status !== 'captured') return { payment };
    if (remote.amount !== payment.amount_paise || remote.currency !== payment.currency) {
      await query('UPDATE payments SET needs_review = 1, review_note = ? WHERE id = ?', [`Amount mismatch: received ${remote.amount} ${remote.currency}`, payment.id], db);
      await record({ ...SYSTEM, action: 'payment.mismatch', entityType: 'payment', entityId: payment.id }, db);
      return { payment, mismatch: true };
    }

    const vehicle = await one('SELECT * FROM vehicles WHERE id = ? FOR UPDATE', [payment.vehicle_id], db);
    const subscription = await one('SELECT * FROM subscriptions WHERE id = ? FOR UPDATE', [payment.subscription_id], db);
    const user = await one('SELECT * FROM users WHERE id = ?', [payment.user_id], db);
    const now = new Date();
    const running = ['active', 'suspended'].includes(subscription.status) && subscription.expires_at > now;
    const start = running ? subscription.expires_at : now;
    const end = addDays(start, payment.duration_days);
    const archived = Boolean(vehicle.deleted_at);

    await query(
      `UPDATE payments SET status = 'paid', razorpay_payment_id = ?, method = ?, paid_at = UTC_TIMESTAMP(), period_start = ?, period_end = ?,
        error_code = NULL, error_description = NULL, needs_review = ?, review_note = ? WHERE id = ?`,
      [remote.id, remote.method ?? null, start, end, archived ? 1 : 0, archived ? 'Paid after the vehicle was removed. Refund is due.' : null, payment.id], db);
    await record({ ...SYSTEM, action: 'payment.paid', entityType: 'payment', entityId: payment.id, metadata: { amount_paise: payment.amount_paise } }, db);
    if (archived) return { payment };

    await query(
      `UPDATE subscriptions SET plan_id = ?, status = IF(status = 'suspended', 'suspended', 'active'), starts_at = ?, expires_at = ?, cancelled_at = NULL WHERE id = ?`,
      [payment.plan_id, running ? subscription.starts_at : now, end, subscription.id], db);
    const { qr, created } = await ensureQr(db, vehicle);
    // Cancelling switches the QR off; paying again switches it back on.
    if (subscription.status === 'cancelled' && qr.status === 'inactive') await query("UPDATE qr_codes SET status = 'active' WHERE id = ?", [qr.id], db);
    if (created) await createCourierOrder(db, vehicle, qr);
    await notify(db, user, {
      type: 'payment',
      title: `Payment received for ${vehicle.registration_number}`,
      body: `We received ${rupees(payment.amount_paise)}. Your subscription is active until ${formatDate(end)}.${created ? ' Your QR code is ready and your card will be couriered to your registered address.' : ''}`,
      link: `/dashboard/vehicles/${vehicle.id}`,
      dedupe: `payment:${payment.id}:paid`,
    });
    return { payment };
  });
  deliverQueued();
  return outcome;
}

/** Reads the truth from Razorpay, captures if only authorised, and settles. */
export async function settleFromApi(paymentId, expectedOrderId) {
  let remote = await razorpay.fetchPayment(paymentId);
  if (remote.order_id !== expectedOrderId) throw badRequest('This payment does not belong to the order.', 'PAYMENT_MISMATCH');
  if (remote.status === 'authorized') {
    const local = await one('SELECT * FROM payments WHERE razorpay_order_id = ?', [expectedOrderId]);
    if (local && remote.amount === local.amount_paise && remote.currency === local.currency) {
      try { remote = await razorpay.capturePayment(remote.id, local.amount_paise, local.currency); }
      catch { remote = await razorpay.fetchPayment(paymentId); } // already captured by another path
    }
  }
  return settlePayment(remote);
}

export async function verifyCheckout(userId, { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature }) {
  const payment = await one('SELECT id FROM payments WHERE razorpay_order_id = ? AND user_id = ?', [orderId, userId]);
  if (!payment) throw notFound('Payment');
  if (!razorpay.checkoutSignatureValid(orderId, paymentId, signature)) {
    await record({ actorType: 'user', actorId: userId, action: 'payment.bad_signature', entityType: 'payment', entityId: payment.id });
    throw badRequest('We could not verify this payment. If you were charged, it will be confirmed automatically or refunded.', 'INVALID_SIGNATURE');
  }
  try {
    await settleFromApi(paymentId, orderId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    log.warn('payment lookup failed; the webhook or reconciliation will settle it', { payment: payment.id, reason: error.message });
  }
  return payment.id;
}

/** Asks Razorpay about an unfinished order. Used by "check status" and the scheduled job. */
export async function reconcilePayment(payment) {
  const attempts = await razorpay.fetchOrderPayments(payment.razorpay_order_id);
  const good = attempts.find((p) => p.status === 'captured') ?? attempts.find((p) => p.status === 'authorized');
  if (good) return settleFromApi(good.id, payment.razorpay_order_id);
  const failed = attempts.find((p) => p.status === 'failed');
  if (failed) return markFailed(failed);
  // An order nobody paid within a day is abandoned. A late capture can still settle it.
  if (payment.created_at < new Date(Date.now() - 86_400_000)) {
    await query("UPDATE payments SET status = 'failed', error_description = 'Payment was not completed' WHERE id = ? AND status = 'pending'", [payment.id]);
  }
  return null;
}

/**
 * The customer closed the payment window. Razorpay is asked first, because the money may already have moved;
 * a payment captured later still settles through the webhook or reconciliation.
 */
export async function abandonPayment(payment) {
  try { await reconcilePayment(payment); }
  catch (error) { log.warn('could not check a closed checkout', { payment: payment.id, reason: error.message }); }
  await query("UPDATE payments SET status = 'cancelled', error_description = 'The payment window was closed' WHERE id = ? AND status = 'pending'", [payment.id]);
}

export const markFailed = (remote) =>
  query("UPDATE payments SET status = 'failed', error_code = ?, error_description = ? WHERE razorpay_order_id = ? AND status IN ('pending','failed','cancelled')", [
    remote.error_code?.slice(0, 80) ?? null, (remote.error_description ?? 'Payment failed').slice(0, 300), remote.order_id]);

export async function refund(id, { amount_paise: requested, reason, cancel_subscription: cancel }, actor) {
  if (!(await getSettings())['payments.refunds_enabled']) throw unavailable('Refunds are switched off in platform settings.', 'REFUNDS_DISABLED');
  const { payment, amount } = await transaction(async (db) => {
    const row = await one('SELECT * FROM payments WHERE id = ? FOR UPDATE', [id], db);
    if (!row) throw notFound('Payment');
    if (!['paid', 'partially_refunded'].includes(row.status)) throw conflict('Only a paid payment can be refunded.', 'NOT_REFUNDABLE');
    const left = row.amount_paise - row.refunded_paise;
    const value = requested ?? left;
    if (value > left) throw badRequest(`At most ${rupees(left)} can be refunded.`, 'REFUND_TOO_LARGE');
    await query("UPDATE payments SET status = 'refund_pending', refund_reason = ? WHERE id = ?", [reason, id], db);
    await record({ ...actor, action: 'payment.refund_requested', entityType: 'payment', entityId: id, metadata: { amount_paise: value, reason, cancel } }, db);
    return { payment: row, amount: value };
  });

  try {
    const result = await razorpay.refundPayment(payment.razorpay_payment_id, amount, `rf_${payment.id}_${payment.refunded_paise}`);
    await query('UPDATE payments SET razorpay_refund_id = ? WHERE id = ?', [result.id, id]);
    if (result.status === 'processed') await applyRefund(payment.razorpay_payment_id, payment.refunded_paise + amount);
  } catch (error) {
    if (error.status >= 400 && error.status < 500) {
      await query("UPDATE payments SET status = ? WHERE id = ? AND status = 'refund_pending'", [payment.status, id]);
      throw new AppError(502, 'REFUND_REJECTED', `Razorpay rejected the refund: ${error.message}`);
    }
    // No clear answer: the money may be on its way, so leave it pending for the webhook or reconciliation.
    log.error('refund outcome unknown', { payment: id, error });
  }

  if (cancel) await cancelSubscription(payment.subscription_id, { actor, reason: 'refund' });
  return one('SELECT * FROM payments WHERE id = ?', [id]);
}

/** `total` is the cumulative refunded amount reported by Razorpay, so replays are harmless. */
export const applyRefund = (razorpayPaymentId, total) =>
  query(
    `UPDATE payments SET refunded_paise = LEAST(amount_paise, GREATEST(refunded_paise, ?)), refunded_at = UTC_TIMESTAMP(),
      status = IF(LEAST(amount_paise, GREATEST(refunded_paise, ?)) >= amount_paise, 'refunded', 'partially_refunded')
      WHERE razorpay_payment_id = ? AND status IN ('paid','refund_pending','partially_refunded')`,
    [total, total, razorpayPaymentId],
  );

export async function reconcileRefund(payment) {
  const remote = await razorpay.fetchPayment(payment.razorpay_payment_id);
  if (remote.amount_refunded > payment.refunded_paise) return applyRefund(remote.id, remote.amount_refunded);
  if (payment.updated_at < new Date(Date.now() - 86_400_000)) {
    await query("UPDATE payments SET status = IF(refunded_paise > 0, 'partially_refunded', 'paid'), needs_review = 1, review_note = 'Refund was requested but Razorpay shows none' WHERE id = ? AND status = 'refund_pending'", [payment.id]);
  }
  return null;
}

export async function cancelSubscription(id, { userId = null, actor, reason = null }) {
  return transaction(async (db) => {
    const sub = await one('SELECT * FROM subscriptions WHERE id = ? FOR UPDATE', [id], db);
    if (!sub || (userId && sub.user_id !== userId)) throw notFound('Subscription');
    if (sub.status === 'cancelled') return sub;
    if (userId && sub.status !== 'active') throw conflict('Only an active subscription can be cancelled.');
    await query("UPDATE subscriptions SET status = 'cancelled', cancelled_at = UTC_TIMESTAMP() WHERE id = ?", [id], db);
    await query("UPDATE qr_codes SET status = 'inactive' WHERE current_vehicle_id = ? AND status IN ('active','expired')", [sub.vehicle_id], db);
    await record({ ...actor, action: 'subscription.cancelled', entityType: 'subscription', entityId: id, metadata: { reason } }, db);
    return { ...sub, status: 'cancelled' };
  });
}

/** Signed Razorpay events. Returns the outcome stored against the event id. */
export async function handleWebhook(eventId, event) {
  const seen = await query("INSERT INTO webhook_events (event_id, event_type) VALUES (?,?) ON DUPLICATE KEY UPDATE id = id", [eventId, event.event]);
  if (!seen.insertId || seen.affectedRows !== 1) {
    const previous = await one('SELECT status FROM webhook_events WHERE event_id = ?', [eventId]);
    if (['processed', 'ignored'].includes(previous?.status)) return 'duplicate';
  }
  const payment = event.payload?.payment?.entity;
  let status = 'processed';
  try {
    if (['payment.captured', 'order.paid'].includes(event.event) && payment) {
      if ((await settlePayment(payment)).unknown) status = 'ignored';
    } else if (event.event === 'payment.authorized' && payment?.order_id) {
      await settleFromApi(payment.id, payment.order_id);
    } else if (event.event === 'payment.failed' && payment) {
      await markFailed(payment);
    } else if (event.event === 'refund.processed' && payment) {
      await applyRefund(payment.id, payment.amount_refunded);
    } else if (event.event === 'refund.failed' && payment) {
      await query("UPDATE payments SET status = IF(refunded_paise > 0, 'partially_refunded', 'paid'), needs_review = 1, review_note = 'Razorpay reported that the refund failed' WHERE razorpay_payment_id = ? AND status = 'refund_pending'", [payment.id]);
    } else status = 'ignored';
    await query('UPDATE webhook_events SET status = ?, error = NULL WHERE event_id = ?', [status, eventId]);
    return status;
  } catch (error) {
    await query("UPDATE webhook_events SET status = 'failed', error = ? WHERE event_id = ?", [String(error.message).slice(0, 300), eventId]);
    throw error; // a 500 makes Razorpay retry
  }
}

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { boot } from './helpers.js';

let t; let plan;
before(async () => { t = await boot('payments'); plan = await t.newPlan(); });
after(() => t.close());

const setup = async () => { const u = await t.newUser(); return { u, v: await t.newVehicle(u) }; };
const order = async (u, v, planId = plan) => (await u.post('/payments/orders', { vehicle_id: v.id, plan_id: planId })).body;
const count = async (table, column, id) => (await t.db.one(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?`, [id])).n;

test('payment creates the subscription, QR code and courier order; nothing exists before it', async () => {
  const { u, v } = await setup();
  const o = await order(u, v);
  assert.equal(o.amount, 49900);
  assert.equal(await count('qr_codes', 'vehicle_id', v.id), 0);
  assert.equal((await u.post('/qr-codes', { vehicle_id: v.id })).body.error.code, 'SUBSCRIPTION_REQUIRED');
  const { proof } = t.customerPays(o);
  const res = await u.post('/payments/verify', proof);
  assert.equal(res.body.payment.status, 'paid');
  const vehicle = (await u.get(`/vehicles/${v.id}`)).body.vehicle;
  assert.equal(vehicle.subscription_status, 'active');
  assert.equal(vehicle.qr_status, 'active');
  const months = (new Date(vehicle.expires_at) - Date.now()) / 86_400_000;
  assert.ok(months > 364 && months < 367);
  const courier = (await u.get('/courier-orders')).body.items;
  assert.equal(courier.length, 1);
  assert.equal(courier[0].address_line, u.details.address_line);
});

test('the client cannot set the price', async () => {
  const { u, v } = await setup();
  const res = await u.post('/payments/orders', { vehicle_id: v.id, plan_id: plan, amount: 100, amount_paise: 100 });
  assert.equal(res.body.amount, 49900);
});

test('a reopened checkout reuses the same order', async () => {
  const { u, v } = await setup();
  assert.equal((await order(u, v)).order_id, (await order(u, v)).order_id);
});

test('a forged signature is refused', async () => {
  const { u, v } = await setup();
  const { proof } = t.customerPays(await order(u, v));
  const res = await u.post('/payments/verify', { ...proof, razorpay_signature: 'a'.repeat(64) });
  assert.equal(res.body.error.code, 'INVALID_SIGNATURE');
  assert.equal(await count('qr_codes', 'vehicle_id', v.id), 0);
});

test('a correctly signed but uncaptured or wrong-amount payment does not activate anything', async () => {
  const { u, v } = await setup();
  const o = await order(u, v);
  await u.post('/payments/verify', t.customerPays(o, { status: 'failed' }).proof);
  await u.post('/payments/verify', t.customerPays(o, { amount: 100 }).proof);
  assert.equal(await count('qr_codes', 'vehicle_id', v.id), 0);
  assert.equal((await t.db.one('SELECT needs_review FROM payments WHERE razorpay_order_id = ?', [o.order_id])).needs_review, 1);
});

test('verification and webhooks arriving together settle exactly once', async () => {
  const { u, v } = await setup();
  const o = await order(u, v);
  const { payment, proof } = t.customerPays(o);
  await Promise.all([u.post('/payments/verify', proof), u.post('/payments/verify', proof), t.webhook('payment.captured', payment), t.webhook('order.paid', payment), t.webhook('payment.captured', payment)]);
  assert.equal(await count('qr_codes', 'vehicle_id', v.id), 1);
  assert.equal(await count('courier_orders', 'vehicle_id', v.id), 1);
  const sub = await t.db.one('SELECT expires_at FROM subscriptions WHERE vehicle_id = ?', [v.id]);
  assert.ok(sub.expires_at - Date.now() < 367 * 86_400_000, 'must not be extended twice');
});

test('many first purchases at the same moment all succeed', async () => {
  const buyers = await Promise.all(Array.from({ length: 16 }, setup));
  await Promise.all(buyers.map(({ u, v }) => t.buy(u, v.id, plan)));
  for (const { v } of buyers) assert.equal(await count('qr_codes', 'vehicle_id', v.id), 1);
});

test('the webhook alone is enough, needs a valid signature, and ignores replays', async () => {
  const { u, v } = await setup();
  const { payment } = t.customerPays(await order(u, v));
  assert.equal((await t.webhook('payment.captured', payment, { secret: 'wrong' })).status, 400);
  assert.equal(await count('qr_codes', 'vehicle_id', v.id), 0);
  assert.equal((await t.webhook('payment.captured', payment, { id: 'evt_1' })).body.status, 'processed');
  assert.equal((await t.webhook('payment.captured', payment, { id: 'evt_1' })).body.status, 'duplicate');
  assert.equal(await count('qr_codes', 'vehicle_id', v.id), 1);
});

test('a failed attempt is recorded and a later success on the same order still works', async () => {
  const { u, v } = await setup();
  const o = await order(u, v);
  await t.webhook('payment.failed', t.customerPays(o, { status: 'failed', error_code: 'BAD', error_description: 'Card declined' }).payment);
  const failed = (await u.get(`/payments/${o.payment_id}`)).body.payment;
  assert.deepEqual([failed.status, failed.error_description], ['failed', 'Card declined']);
  await u.post('/payments/verify', t.customerPays(o).proof);
  assert.equal((await u.get(`/payments/${o.payment_id}`)).body.payment.status, 'paid');
});

test('a payment made while the browser was closed is found by "check status"', async () => {
  const { u, v } = await setup();
  const o = await order(u, v);
  assert.equal((await u.post(`/payments/${o.payment_id}/refresh`)).body.payment.status, 'pending');
  t.customerPays(o, { status: 'authorized' });
  assert.equal((await u.post(`/payments/${o.payment_id}/refresh`)).body.payment.status, 'paid');
});

test('a provider outage is reported and does not leave a stuck order', async () => {
  const { u, v } = await setup();
  t.rzp.down = true;
  const res = await u.post('/payments/orders', { vehicle_id: v.id, plan_id: plan });
  t.rzp.down = false;
  assert.equal(res.status, 502);
  assert.equal((await u.post('/payments/orders', { vehicle_id: v.id, plan_id: plan })).status, 201);
});

test('renewal adds a year to the current end date and keeps the same QR and card', async () => {
  const { u, v } = await setup();
  const first = await t.buy(u, v.id, plan);
  const before = new Date((await u.get(`/vehicles/${v.id}`)).body.vehicle.expires_at);
  const o = await order(u, v);
  await u.post('/payments/verify', t.customerPays(o).proof);
  const vehicle = (await u.get(`/vehicles/${v.id}`)).body.vehicle;
  assert.ok(Math.abs(new Date(vehicle.expires_at) - before - 365 * 86_400_000) < 2 * 86_400_000);
  assert.equal(vehicle.qr_id, first.qr.id);
  assert.equal(await count('courier_orders', 'vehicle_id', v.id), 1);
});

test('expiry switches the QR off and renewal switches it back on', async () => {
  const { expireDue } = await import('../src/services/subscriptionService.js');
  const { u, v } = await setup();
  const { token } = await t.buy(u, v.id, plan);
  await t.db.query('UPDATE subscriptions SET expires_at = UTC_TIMESTAMP() - INTERVAL 1 MINUTE WHERE vehicle_id = ?', [v.id]);
  assert.equal((await t.client().get(`/public/qr/${token}`)).status, 403, 'blocked even before the job runs');
  await expireDue();
  const expired = (await u.get(`/vehicles/${v.id}`)).body.vehicle;
  assert.deepEqual([expired.subscription_status, expired.qr_status], ['expired', 'expired']);
  assert.equal((await u.post(`/qr-codes/${expired.qr_id}/activate`)).body.error.code, 'SUBSCRIPTION_REQUIRED');
  await u.post('/payments/verify', t.customerPays(await order(u, v)).proof);
  assert.equal((await t.client().get(`/public/qr/${token}`)).status, 200);
});

test('refunds: partial, then the rest, capped, with subscription cancellation', async () => {
  const admin = await t.newAdmin('finance');
  const { u, v } = await setup();
  const { order: o, token } = await t.buy(u, v.id, plan);
  const refund = (body) => admin.post(`/admin/payments/${o.payment_id}/refund`, { reason: 'Customer request', ...body });
  assert.equal((await refund({ amount_paise: 60000 })).body.error.code, 'REFUND_TOO_LARGE');
  assert.equal((await refund({ amount_paise: 10000 })).body.payment.status, 'partially_refunded');
  assert.equal((await t.client().get(`/public/qr/${token}`)).status, 200);
  const done = await refund({ cancel_subscription: true });
  assert.deepEqual([done.body.payment.status, done.body.payment.refunded_paise], ['refunded', 49900]);
  assert.equal((await t.client().get(`/public/qr/${token}`)).status, 403);
  assert.equal((await refund({})).status, 409);
});

test('an asynchronous refund completes through the webhook', async () => {
  const admin = await t.newAdmin();
  const { u, v } = await setup();
  const { order: o, payment } = await t.buy(u, v.id, plan);
  t.rzp.refundStatus = 'pending';
  const res = await admin.post(`/admin/payments/${o.payment_id}/refund`, { reason: 'Duplicate' });
  t.rzp.refundStatus = 'processed';
  assert.equal(res.body.payment.status, 'refund_pending');
  await t.webhook('refund.processed', { ...payment, amount_refunded: payment.amount });
  assert.equal((await u.get(`/payments/${o.payment_id}`)).body.payment.status, 'refunded');
});

test('a paid vehicle is archived, not deleted, and only after cancelling', async () => {
  const { u, v } = await setup();
  await t.buy(u, v.id, plan);
  assert.equal((await u.del(`/vehicles/${v.id}`)).body.error.code, 'SUBSCRIPTION_ACTIVE');
  assert.equal((await u.patch(`/vehicles/${v.id}`, { registration_number: 'GJ01ZZ9999' })).body.error.code, 'REGISTRATION_LOCKED');
  await u.post(`/subscriptions/${(await u.get(`/vehicles/${v.id}`)).body.vehicle.subscription_id}/cancel`);
  assert.equal((await u.del(`/vehicles/${v.id}`)).status, 204);
  assert.equal(await count('vehicles', 'id', v.id), 1);
  assert.equal(await count('payments', 'vehicle_id', v.id), 1);
  await t.newVehicle(u, { registration_number: v.registration_number });
});

test('money paid for a removed vehicle is kept and flagged for refund', async () => {
  const { u, v } = await setup();
  const o = await order(u, v);
  await u.del(`/vehicles/${v.id}`);
  await t.webhook('payment.captured', t.customerPays(o).payment);
  const row = await t.db.one('SELECT status, needs_review FROM payments WHERE id = ?', [o.payment_id]);
  assert.deepEqual([row.status, row.needs_review], ['paid', 1]);
  assert.equal(await count('qr_codes', 'vehicle_id', v.id), 0);
});

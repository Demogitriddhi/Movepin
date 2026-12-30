import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { promisify } from 'node:util';
import { boot } from './helpers.js';

const DAY = 86_400_000;
const MESSAGE = "This vehicle owner's subscription is inactive or expired. Please ask the vehicle owner to activate their subscription to access contact details.";
let t; let annual;
before(async () => { t = await boot('subscription'); annual = (await t.client().get('/public/plans')).body.items[0]; });
after(() => t.close());

const owner = async () => { const u = await t.newUser(); return { u, v: await t.newVehicle(u) }; };
const start = async (u, v) => (await u.post('/payments/orders', { vehicle_id: v.id, plan_id: annual.id })).body;
const sub = (v) => t.db.one('SELECT * FROM subscriptions WHERE vehicle_id = ?', [v.id]);
const expire = async (v) => {
  // Move the whole term into the past instead of waiting a year.
  await t.db.query('UPDATE subscriptions SET starts_at = starts_at - INTERVAL 365 DAY, expires_at = expires_at - INTERVAL 365 DAY WHERE vehicle_id = ?', [v.id]);
  await (await import('../src/services/subscriptionService.js')).expireDue();
};
/** Every private value of this owner and vehicle, none of which may appear in a refusal. */
const assertPrivate = (body, u, v, qr) => {
  const text = JSON.stringify(body).toLowerCase();
  for (const secret of [u.details.full_name, 'asha', u.details.mobile, u.details.email, u.details.city, u.details.address_line, v.registration_number, v.brand, v.model, qr?.reference]) {
    if (secret) assert.ok(!text.includes(String(secret).toLowerCase()), `leaked ${secret}`);
  }
};

test('the annual plan is ₹365 + 18% GST = ₹430.70 for 365 days', () => {
  assert.deepEqual([annual.price_paise, annual.gst_rate_bps, annual.gst_paise, annual.total_paise, annual.duration_days], [36500, 1800, 6570, 43070, 365]);
});

test('a verified payment stores the breakdown and activates for exactly 365 days', async () => {
  const { u, v } = await owner();
  const order = await start(u, v);
  assert.equal(order.amount, 43070);
  assert.equal(t.rzp.orders.get(order.order_id).amount, 43070, 'Razorpay is asked for the full total');
  assert.equal((await sub(v)).status, 'pending');
  const { proof, payment } = t.customerPays(order);
  assert.equal((await u.post('/payments/verify', proof)).body.payment.status, 'paid');
  const s = await sub(v);
  assert.equal(s.status, 'active');
  assert.equal(s.expires_at - s.starts_at, 365 * DAY);
  const row = (await u.get('/payments')).body.items[0];
  assert.deepEqual([row.base_paise, row.gst_paise, row.amount_paise, row.razorpay_order_id, row.razorpay_payment_id], [36500, 6570, 43070, order.order_id, payment.id]);
  assert.ok(row.paid_at && row.period_start && row.period_end);
});

test('the browser alone cannot activate anything', async () => {
  const { u, v } = await owner();
  const order = await start(u, v);
  for (const body of [{}, { status: 'paid' }, { razorpay_order_id: order.order_id, razorpay_payment_id: 'pay_FAKE1', razorpay_signature: crypto.randomBytes(32).toString('hex') }]) {
    assert.ok((await u.post('/payments/verify', body)).status >= 400);
  }
  assert.equal((await sub(v)).status, 'pending');
  assert.equal((await t.db.one('SELECT COUNT(*) AS n FROM qr_codes WHERE vehicle_id = ?', [v.id])).n, 0);
});

test('a closed payment window is recorded as cancelled, and can be retried or settle late', async () => {
  const { u, v } = await owner();
  const order = await start(u, v);
  assert.equal((await u.post(`/payments/${order.payment_id}/cancel`)).body.payment.status, 'cancelled');
  assert.equal((await sub(v)).status, 'pending');
  const again = await start(u, v);
  assert.equal(again.order_id, order.order_id);
  assert.equal((await u.get(`/payments/${order.payment_id}`)).body.payment.status, 'pending');
  await u.post(`/payments/${order.payment_id}/cancel`);
  await t.webhook('payment.captured', t.customerPays(order).payment);
  assert.equal((await u.get(`/payments/${order.payment_id}`)).body.payment.status, 'paid');
  assert.equal((await u.post(`/payments/${order.payment_id}/cancel`)).body.payment.status, 'paid', 'a paid payment cannot be cancelled');
});

test('closing the window after paying still counts as paid', async () => {
  const { u, v } = await owner();
  const order = await start(u, v);
  t.customerPays(order);
  assert.equal((await u.post(`/payments/${order.payment_id}/cancel`)).body.payment.status, 'paid');
});

test('another owner cannot cancel or read my payment', async () => {
  const { u, v } = await owner();
  const order = await start(u, v);
  const other = await t.newUser();
  assert.equal((await other.post(`/payments/${order.payment_id}/cancel`)).status, 404);
  assert.equal((await other.get(`/payments/${order.payment_id}`)).status, 404);
});

test('active subscription: the scan shows permitted details; without one, every public route refuses', async () => {
  const { u, v } = await owner();
  const { token, qr } = await t.buy(u, v.id, annual.id);
  const visitor = t.client();
  const form = await t.scanAndWait(visitor, token);
  assert.equal((await visitor.get(`/public/qr/${token}`)).body.vehicle.registration_number, v.registration_number);
  const sent = await visitor.post(`/public/qr/${token}/requests`, { request_type: 'message', message: 'Your lights are on', form_token: form });
  assert.equal(sent.status, 201);
  const requestId = (await u.get('/contact-requests')).body.items[0].id;
  await u.patch(`/contact-requests/${requestId}`, { status: 'acknowledged', owner_reply: 'Asha here, coming' });

  const refusals = async (state) => {
    const visitor = t.client(); // a new person each time, so the rate limiter does not answer first
    const calls = [
      () => visitor.get(`/public/qr/${token}`),
      () => visitor.get(`/public/qr/${token}?status=active&subscription=active&user_id=${u.id}`),
      () => visitor.post(`/public/qr/${token}/requests`, { request_type: 'message', message: 'Hello there', form_token: form }),
      () => visitor.post(`/public/qr/${token}/call`, { phone: '9812345678', form_token: form }),
      () => visitor.get(`/public/requests/${sent.body.status_token}`),
      () => visitor.post(`/public/requests/${sent.body.status_token}/cancel`),
    ];
    for (const call of calls) {
      const res = await call();
      assert.deepEqual([res.status, res.body.error?.code, res.body.error?.message], [403, 'SUBSCRIPTION_INACTIVE', MESSAGE], state);
      assertPrivate(res.body, u, v, qr);
    }
  };

  const live = await sub(v);
  const put = (status, at) => t.db.query('UPDATE subscriptions SET status = ?, expires_at = ? WHERE vehicle_id = ?', [status, at, v.id]);
  await put('active', new Date(Date.now() - 1000)); await refusals('date passed, job not run yet');
  await put('expired', new Date(Date.now() - 1000)); await refusals('expired');
  await put('cancelled', live.expires_at); await refusals('cancelled');
  await put('pending', null); await refusals('never paid');
  await put('suspended', live.expires_at); await refusals('suspended');
  await u.patch('/auth/preferences', { display_name: '', name_visibility: 'full', call_mode: 'direct', notify_email: true, notify_sms: true, notify_whatsapp: true });
  await refusals('direct calls allowed, still no number');
  await put('active', live.expires_at);
  assert.equal((await visitor.get(`/public/qr/${token}`)).status, 200, 'the same QR works again');

  for (const url of [`/qr-codes/${qr.id}`, `/qr-codes/${qr.id}/card.pdf`, `/vehicles/${v.id}`, '/contact-requests', '/scans']) assert.equal((await visitor.get(url)).status, 401, url);
});

test('expiry is automatic, keeps all records, locks paid features, and renewal starts a new 365 days', async () => {
  const { u, v } = await owner();
  const { token, qr } = await t.buy(u, v.id, annual.id);
  await expire(v);
  assert.equal((await sub(v)).status, 'expired');
  assert.equal((await t.client().get(`/public/qr/${token}`)).status, 403);
  for (const call of [u.get(`/qr-codes/${qr.id}/image.png`), u.get(`/qr-codes/${qr.id}/card.pdf`), u.post(`/qr-codes/${qr.id}/regenerate`), u.post(`/qr-codes/${qr.id}/activate`), u.post('/courier-orders', { vehicle_id: v.id })]) {
    assert.equal((await call).body.error?.code ?? 'binary', 'SUBSCRIPTION_REQUIRED');
  }
  assert.equal((await u.get('/payments')).body.total, 1, 'history is kept');

  const { proof } = t.customerPays(await start(u, v));
  await u.post('/payments/verify', proof);
  const s = await sub(v);
  assert.equal(s.status, 'active');
  assert.ok(Math.abs(s.starts_at - Date.now()) < 10_000);
  assert.equal(s.expires_at - s.starts_at, 365 * DAY);
  assert.equal((await t.client().get(`/public/qr/${token}`)).status, 200);
  const history = (await u.get('/payments')).body.items;
  assert.deepEqual(history.map((p) => p.purpose), ['renewal', 'new']);
});

test('one day before the end it still works; one second after it does not', async () => {
  const { u, v } = await owner();
  const { token } = await t.buy(u, v.id, annual.id);
  const { expireDue } = await import('../src/services/subscriptionService.js');
  const shift = (sql) => t.db.query(`UPDATE subscriptions SET expires_at = UTC_TIMESTAMP() ${sql} WHERE vehicle_id = ?`, [v.id]);
  await shift('+ INTERVAL 1 DAY'); await expireDue();
  assert.equal((await t.client().get(`/public/qr/${token}`)).status, 200);
  await shift('- INTERVAL 1 SECOND'); await expireDue();
  assert.equal((await sub(v)).status, 'expired');
});

test('admin sees subscription totals, filters and a per-user history', async () => {
  const admin = await t.newAdmin();
  const { u, v } = await owner();
  await t.newUser();
  const before = (await admin.get('/admin/overview')).body.totals;
  const failing = await start(u, v);
  await t.webhook('payment.failed', t.customerPays(failing, { status: 'failed', error_code: 'BAD', error_description: 'Declined' }).payment);
  let now = (await admin.get('/admin/overview')).body.totals;
  assert.equal(now.payments_failed, before.payments_failed + 1);
  await t.buy(u, v.id, annual.id);
  now = (await admin.get('/admin/overview')).body.totals;
  assert.equal(now.active_subscriptions, before.active_subscriptions + 1);
  assert.equal(now.payments_successful, before.payments_successful + 1);
  assert.equal(now.revenue_paise, before.revenue_paise + 43070);
  assert.equal(now.users_without_subscription, before.users_without_subscription - 1);
  const none = (await admin.get('/admin/users?status=no_subscription&limit=100')).body;
  assert.equal(none.total, now.users_without_subscription);
  assert.ok(!none.items.some((x) => x.id === u.id));
  await expire(v);
  const detail = (await admin.get(`/admin/users/${u.id}`)).body;
  assert.deepEqual([detail.subscription_history.payments[0].base_paise, detail.subscription_history.payments[0].gst_paise], [36500, 6570]);
  assert.ok(detail.subscription_history.changes.some((c) => c.action === 'subscription.expired'));
  assert.ok(!JSON.stringify(detail).includes('password'));
  const support = await t.newAdmin('support');
  assert.deepEqual((await support.get(`/admin/users/${u.id}`)).body.subscription_history.payments, []);
  assert.equal((await support.get('/admin/overview')).body.totals.payments_failed, undefined);
});

test('validation: mobile, email, password and names on every account form', async () => {
  const reject = async (over, field) => {
    const res = await t.client().post('/auth/register/request-otp', t.person(over));
    assert.equal(res.status, 422, JSON.stringify(over));
    assert.ok(res.body.error.fields[field], `${JSON.stringify(over)} → ${JSON.stringify(res.body.error.fields)}`);
  };
  for (const mobile of ['987654321', '98765432100', '98765abcde', '98765-4321', '98765 43210', '+919876543210', '1234567890', '']) await reject({ mobile }, 'mobile');
  for (const email of ['nope', 'a@b', 'a b@example.com', '@example.com', 'a@example..com', '']) await reject({ email }, 'email');
  for (const password of ['Ab@1234', 'parknudge@123', 'PARKNUDGE@123', 'ParkNudge@abc', 'ParkNudge123', '']) await reject({ password }, 'password');
  await reject({ confirm_password: 'Different@123' }, 'confirm_password');
  await reject({ confirm_password: undefined }, 'confirm_password');
  await reject({ full_name: '   ' }, 'full_name');
  await reject({ full_name: '12345' }, 'full_name');
  await reject({ city_id: '<b>1</b>' }, 'city_id');
  await reject({ state_id: 1 }, 'state_id');
  const ok = await t.register(t.person({ email: '  Trim.Me@Example.com ', full_name: '  Asha Verma ', password: 'ParkNudge@123' }));
  assert.deepEqual([ok.status, ok.body.user.email, ok.body.user.full_name], [201, 'trim.me@example.com', 'Asha Verma']);

  const u = await t.newUser();
  assert.ok((await u.post('/auth/change-password', { current_password: u.details.password, new_password: 'weak', confirm_password: 'weak' })).body.error.fields.new_password);
  assert.ok((await u.post('/auth/change-password', { current_password: u.details.password, new_password: 'ParkNudge@123', confirm_password: 'ParkNudge@124' })).body.error.fields.confirm_password);
  assert.ok((await u.patch('/auth/me', { ...u.details, mobile: '98 7654 3210' })).body.error.fields.mobile);
});

test('validation: vehicle, scan and admin forms', async () => {
  const u = await t.newUser();
  const vehicle = { vehicle_type: 'car', registration_number: 'MH12XY0001', brand: 'Tata', model: 'Nexon', colour: 'Blue' };
  for (const [field, value] of [['vehicle_type', 'boat'], ['registration_number', 'ABC'], ['brand', '  '], ['model', '---'], ['colour', '123']]) {
    assert.ok((await u.post('/vehicles', { ...vehicle, [field]: value })).body.error.fields[field], field);
  }
  const v = await t.newVehicle(u);
  const { token } = await t.buy(u, v.id, annual.id);
  const visitor = t.client();
  const form = await t.scanAndWait(visitor, token);
  assert.ok((await visitor.post(`/public/qr/${token}/requests`, { request_type: 'message', message: '   ', form_token: form })).body.error.fields.message);
  assert.ok((await visitor.post(`/public/qr/${token}/call`, { phone: '98123', form_token: form })).body.error.fields.phone);
  const admin = await t.newAdmin();
  const plan = { code: 'p1', name: 'Plan', description: '', price_paise: 100, gst_rate_bps: 1800, duration_days: 365, is_active: false };
  for (const [field, value] of [['price_paise', -1], ['gst_rate_bps', 9000], ['duration_days', 0], ['name', '']]) {
    assert.ok((await admin.post('/admin/plans', { ...plan, [field]: value })).body.error.fields[field], field);
  }
  assert.ok((await admin.patch(`/admin/users/${u.id}`, { ...u.details, mobile: 'abc' })).body.error.fields.mobile);
  assert.ok((await admin.put('/admin/settings', { 'website.support_email': 'nope' })).body.error.fields['website.support_email']);
});

test('initial admin: created once, hashed, able to sign in; repeating changes nothing', async () => {
  const run = promisify(execFile);
  const email = 'first.admin@example.com';
  const password = `Aa1@${crypto.randomBytes(8).toString('hex')}`;
  await t.db.query("DELETE FROM auth_sessions WHERE principal_type = 'admin'");
  await t.db.query('DELETE FROM system_settings');
  await t.db.query('DELETE FROM admin_users');
  const init = (env = {}) => run(process.execPath, [path.resolve(import.meta.dirname, '../scripts/create-admin.js'), '--initial'], { env: { ...process.env, ADMIN_EMAIL: email, ADMIN_PASSWORD: password, ...env } });
  await assert.rejects(init({ ADMIN_PASSWORD: 'weak' }), /at least 8/);
  const both = await Promise.all([init(), init()]);
  assert.equal(both.filter((r) => r.stdout.includes('Created')).length, 1, 'two setups at once create one admin');
  assert.ok(both.every((r) => !(r.stdout + r.stderr).includes(password)));
  await init({ ADMIN_EMAIL: 'second@example.com' });
  const rows = await t.db.query('SELECT * FROM admin_users');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].role, 'super_admin');
  assert.match(rows[0].password_hash, /^\$2[aby]\$12\$/);
  const c = t.client();
  const res = await c.post('/admin/auth/login', { email, password });
  assert.deepEqual([res.status, res.body.admin.permissions], [200, ['*']]);
  assert.ok(!JSON.stringify(res.body).includes('password'));
  assert.equal((await c.get('/admin/settings')).status, 200);
});

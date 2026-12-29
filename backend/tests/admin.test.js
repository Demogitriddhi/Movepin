import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { boot } from './helpers.js';

let t; let admin; let plan; let u; let v; let deal;
before(async () => {
  t = await boot('admin');
  admin = await t.newAdmin();
  plan = (await admin.post('/admin/plans', { code: 'annual-test', name: 'Annual', description: '', price_paise: 49900, gst_rate_bps: 0, duration_days: 365, is_active: true })).body.plan;
  u = await t.newUser();
  v = await t.newVehicle(u);
  deal = await t.buy(u, v.id, plan.id);
});
after(() => t.close());

test('a price change applies to new orders only', async () => {
  await admin.put(`/admin/plans/${plan.id}`, { ...plan, price_paise: 59900, is_active: true, description: '' });
  assert.equal((await t.client().get('/public/plans')).body.items.find((p) => p.id === plan.id).price_paise, 59900);
  const w = await t.newVehicle(u);
  assert.equal((await u.post('/payments/orders', { vehicle_id: w.id, plan_id: plan.id })).body.amount, 59900);
  assert.equal((await u.get(`/payments/${deal.order.payment_id}`)).body.payment.amount_paise, 49900);
});

test('overview totals come from the data', async () => {
  const { body } = await admin.get('/admin/overview');
  assert.deepEqual([body.totals.users, body.totals.active_qr, body.totals.revenue_paise, body.totals.pending_courier], [1, 1, 49900, 1]);
  assert.equal(body.revenue.length, 1);
  assert.ok(body.activity.length > 0);
});

test('every list responds with search, status and date filters', async () => {
  const today = new Date().toISOString().slice(0, 10);
  for (const [path, status] of [['users', 'active'], ['vehicles', 'active'], ['vehicles', 'removed'], ['qr-codes', 'active'], ['subscriptions', 'expired'], ['payments', 'paid'], ['payments', 'needs_review'], ['courier-orders', 'open'], ['contact-requests', 'pending'], ['scans', 'shown'], ['notifications', 'sent']]) {
    const res = await admin.get(`/admin/${path}?q=a&status=${status}&from=2020-01-01&to=${today}&page=1&limit=5&user_id=${u.id}`);
    assert.equal(res.status, 200, `${path}: ${JSON.stringify(res.body)}`);
  }
  assert.equal((await admin.get(`/admin/vehicles?q=${v.registration_number}`)).body.total, 1);
  assert.equal((await admin.get('/admin/users?status=bogus')).status, 422);
});

test('admin edits a user and a vehicle, with an audit trail', async () => {
  const d = u.details;
  const res = await admin.patch(`/admin/users/${u.id}`, { ...d, full_name: 'Corrected Name' });
  assert.equal(res.body.user.full_name, 'Corrected Name');
  assert.equal((await admin.patch(`/admin/vehicles/${v.id}`, { registration_number: 'MH14ZZ0001' })).body.vehicle.registration_number, 'MH14ZZ0001');
  const log = (await admin.get('/admin/activity?limit=100')).body.items.map((i) => i.action);
  for (const action of ['user.updated', 'vehicle.updated', 'plan.created', 'payment.paid']) assert.ok(log.includes(action), action);
});

test('an admin suspension cannot be undone by the owner', async () => {
  const id = deal.qr.id;
  await admin.post(`/admin/qr-codes/${id}/status`, { status: 'suspended', reason: 'Reported' });
  assert.equal((await t.client().get(`/public/qr/${deal.token}`)).status, 410);
  for (const act of ['activate', 'deactivate', 'regenerate']) assert.equal((await u.post(`/qr-codes/${id}/${act}`)).body.error.code, 'QR_SUSPENDED');
  await admin.post(`/admin/qr-codes/${id}/status`, { status: 'active' });
  assert.equal((await t.client().get(`/public/qr/${deal.token}`)).status, 200);
  await admin.post(`/admin/vehicles/${v.id}/status`, { status: 'inactive' });
  assert.equal((await u.post(`/vehicles/${v.id}/activate`)).status, 403);
  await admin.post(`/admin/vehicles/${v.id}/status`, { status: 'active' });
});

test('courier: rules, printing, dispatch, tracking and delivery', async () => {
  const { id } = (await admin.get(`/admin/courier-orders?user_id=${u.id}`)).body.items[0];
  const move = (b) => admin.patch(`/admin/courier-orders/${id}`, b);
  assert.equal((await move({ status: 'delivered' })).body.error.code, 'INVALID_TRANSITION');
  const pdf = await admin.get(`/admin/courier-orders/print?ids=${id}`);
  assert.equal(pdf.body.subarray(0, 4).toString(), '%PDF');
  await move({ status: 'printed' });
  assert.equal((await move({ status: 'dispatched' })).status, 422);
  assert.equal((await move({ status: 'dispatched', courier_partner: 'India Post', tracking_number: 'EE123456789IN', tracking_url: 'javascript:alert(1)' })).status, 422);
  assert.equal((await move({ status: 'dispatched', courier_partner: 'India Post', tracking_number: 'EE123456789IN' })).status, 200);
  await move({ status: 'in_transit' });
  await move({ status: 'delivered' });
  const mine = (await u.get('/courier-orders')).body.items[0];
  assert.deepEqual([mine.status, mine.tracking_number], ['delivered', 'EE123456789IN']);
  assert.ok(mine.dispatched_at && mine.delivered_at);
  assert.deepEqual(mine.events.map((e) => e.status), ['pending', 'printed', 'dispatched', 'in_transit', 'delivered']);
  assert.equal((await admin.post(`/admin/courier-orders/${id}/book`)).status, 409);
});

test('subscriptions: extend, suspend, restore, cancel', async () => {
  const sub = (await admin.get('/admin/subscriptions?status=active')).body.items[0];
  const before = new Date(sub.expires_at);
  const extended = (await admin.post(`/admin/subscriptions/${sub.id}/renew`, { days: 90, reason: 'Goodwill' })).body.subscription;
  assert.ok(new Date(extended.expires_at) - before === 90 * 86_400_000);
  await admin.post(`/admin/subscriptions/${sub.id}/suspend`, { suspended: true, reason: 'Check' });
  assert.equal((await t.client().get(`/public/qr/${deal.token}`)).status, 403);
  await admin.post(`/admin/subscriptions/${sub.id}/suspend`, { suspended: false, reason: 'Cleared' });
  assert.equal((await t.client().get(`/public/qr/${deal.token}`)).status, 200);
  const unpaid = (await admin.get('/admin/subscriptions?status=pending')).body.items[0];
  assert.equal((await admin.post(`/admin/subscriptions/${unpaid.id}/renew`, { days: 365, reason: 'Free' })).status, 409, 'no QR without a payment');
});

test('reports preview and export, with formulas defused', async () => {
  // Validation now refuses this name, but older or imported rows must still export safely.
  const odd = await t.newUser();
  await t.db.query('UPDATE users SET full_name = ? WHERE id = ?', ['=HYPERLINK("x")', odd.id]);
  for (const name of ['users', 'vehicles', 'subscriptions', 'revenue', 'courier']) {
    const json = await admin.get(`/admin/reports/${name}?from=2020-01-01`);
    assert.ok(json.body.rows.length >= 1, name);
    const xlsx = await admin.get(`/admin/reports/${name}?format=xlsx`);
    assert.equal(xlsx.body.subarray(0, 2).toString(), 'PK', name);
  }
  const csv = (await admin.get('/admin/reports/users?format=csv')).body.toString();
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(!csv.includes('Lotus'), 'the user report must not contain addresses');
  assert.equal((await admin.get('/admin/reports/constructor')).status, 404);
});

test('settings are validated and take effect', async () => {
  assert.equal((await admin.put('/admin/settings', { 'contact.max_per_sender_10min': 'lots' })).status, 422);
  assert.equal((await admin.put('/admin/settings', { 'db.password': 'x' })).status, 422);
  const res = await admin.put('/admin/settings', { 'website.brand_name': 'Sample Brand', 'payments.enabled': false });
  assert.equal(res.status, 200);
  assert.ok(!JSON.stringify(res.body).includes(process.env.RAZORPAY_KEY_SECRET));
  assert.equal((await t.client().get('/public/config')).body.brand_name, 'Sample Brand');
  assert.equal((await u.post('/payments/orders', { vehicle_id: v.id, plan_id: plan.id })).body.error.code, 'PAYMENTS_DISABLED');
});

test('scheduled jobs: reminders are sent once, old sender details are erased', async () => {
  const { remindExpiring } = await import('../src/services/subscriptionService.js');
  const { purgeOldData } = await import('../src/jobs/index.js');
  await t.db.query("UPDATE subscriptions SET expires_at = UTC_TIMESTAMP() + INTERVAL 5 DAY WHERE vehicle_id = ?", [v.id]);
  await remindExpiring();
  await remindExpiring();
  const { n } = await t.db.one("SELECT COUNT(*) AS n FROM notifications WHERE channel = 'in_app' AND title LIKE 'Subscription ending soon%'");
  assert.equal(n, 1);
  await t.db.query("INSERT INTO contact_requests (user_id, vehicle_id, qr_code_id, request_type, message, scanner_phone, ip_hash, status_token_hash, created_at) VALUES (?,?,?,'message','old','9812345678',?,?, UTC_TIMESTAMP() - INTERVAL 400 DAY)", [u.id, v.id, deal.qr.id, 'a'.repeat(64), 'b'.repeat(64)]);
  await purgeOldData();
  const old = await t.db.one('SELECT * FROM contact_requests WHERE status_token_hash = ?', ['b'.repeat(64)]);
  assert.deepEqual([old.scanner_phone, old.ip_hash], [null, null]);
});

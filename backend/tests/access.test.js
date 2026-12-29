import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { boot } from './helpers.js';

let t; let plan; let a; let b; let v; let deal;
before(async () => {
  t = await boot('access');
  plan = await t.newPlan();
  a = await t.newUser();
  b = await t.newUser();
  v = await t.newVehicle(a);
  deal = await t.buy(a, v.id, plan);
});
after(() => t.close());

test('every owner and admin route rejects anonymous visitors', async () => {
  const c = t.client();
  for (const u of ['/auth/me', '/dashboard', '/vehicles', `/vehicles/${v.id}`, '/payments', '/qr-codes', `/qr-codes/${deal.qr.id}/card.pdf`, '/subscriptions', '/contact-requests', '/notifications', '/scans', '/courier-orders', '/admin/overview', '/admin/users', '/admin/settings', '/admin/reports/users']) {
    assert.equal((await c.get(u)).status, 401, u);
  }
});

test('another owner cannot read or change anything', async () => {
  const sub = (await a.get('/subscriptions')).body.items[0];
  const courier = (await a.get('/courier-orders')).body.items[0];
  const { insertId } = await t.db.query("INSERT INTO contact_requests (user_id, vehicle_id, qr_code_id, request_type, message, status_token_hash) VALUES (?,?,?,'message','hi there',?)", [a.id, v.id, deal.qr.id, 'f'.repeat(64)]);
  const tries = [
    b.get(`/vehicles/${v.id}`), b.patch(`/vehicles/${v.id}`, { colour: 'Black' }), b.del(`/vehicles/${v.id}`), b.post(`/vehicles/${v.id}/deactivate`),
    b.get(`/qr-codes/${deal.qr.id}`), b.get(`/qr-codes/${deal.qr.id}/image.png`), b.get(`/qr-codes/${deal.qr.id}/card.pdf`),
    b.post(`/qr-codes/${deal.qr.id}/deactivate`), b.post(`/qr-codes/${deal.qr.id}/regenerate`), b.post('/qr-codes', { vehicle_id: v.id }),
    b.get(`/payments/${deal.order.payment_id}`), b.post(`/payments/${deal.order.payment_id}/refresh`), b.post('/payments/orders', { vehicle_id: v.id, plan_id: plan }), b.post('/payments/verify', deal.proof),
    b.post(`/subscriptions/${sub.id}/cancel`), b.get(`/courier-orders/${courier.id}`), b.post('/courier-orders', { vehicle_id: v.id }),
    b.patch(`/contact-requests/${insertId}`, { status: 'resolved' }), b.post(`/contact-requests/${insertId}/block`),
  ];
  (await Promise.all(tries)).forEach((r, i) => assert.equal(r.status, 404, `attempt ${i}`));
  for (const u of ['/vehicles', '/payments', '/qr-codes', '/subscriptions', '/contact-requests', '/scans', '/courier-orders']) assert.equal((await b.get(u)).body.items.length, 0, u);
  assert.equal((await a.get(`/vehicles/${v.id}`)).body.vehicle.qr_status, 'active');
});

test('an owner session is useless on admin routes, and the reverse', async () => {
  assert.equal((await a.get('/admin/users')).status, 401);
  const swap = t.client();
  swap.useCookie(a.cookie().replace('pn_user', 'pn_admin'));
  assert.equal((await swap.get('/admin/users')).status, 401);
  assert.equal((await (await t.newAdmin()).get('/vehicles')).status, 401);
});

test('admin roles are enforced', async () => {
  const [support, finance, ops] = await Promise.all(['support', 'finance', 'operations'].map((r) => t.newAdmin(r)));
  assert.equal((await support.get('/admin/users')).status, 200);
  assert.equal((await support.post(`/admin/users/${b.id}/status`, { status: 'suspended', reason: 'test' })).status, 403);
  assert.equal((await support.get('/admin/payments')).status, 403);
  assert.equal((await finance.get('/admin/payments')).status, 200);
  assert.equal((await finance.get('/admin/courier-orders')).status, 403);
  assert.equal((await finance.get('/admin/reports/courier')).status, 403);
  assert.equal((await ops.get('/admin/reports/revenue')).status, 403);
  assert.equal((await ops.post(`/admin/payments/${deal.order.payment_id}/refund`, { reason: 'nope' })).status, 403);
  assert.equal((await ops.get('/admin/settings')).status, 403);
  assert.equal((await ops.get('/admin/overview')).body.totals.revenue_paise, undefined);
});

test('suspending an account signs it out and hides its vehicles', async () => {
  const admin = await t.newAdmin();
  const u = await t.newUser();
  const { token } = await t.buy(u, (await t.newVehicle(u)).id, plan);
  await admin.post(`/admin/users/${u.id}/status`, { status: 'suspended', reason: 'Abuse' });
  assert.equal((await u.get('/auth/me')).status, 401);
  assert.equal((await t.client().post('/auth/login', { identifier: u.details.email, password: u.details.password })).status, 403);
  assert.equal((await t.client().get(`/public/qr/${token}`)).status, 410);
});

test('SQL injection attempts are treated as text', async () => {
  const admin = await t.newAdmin();
  const res = await admin.get(`/admin/users?q=${encodeURIComponent("' OR 1=1 -- ")}`);
  assert.deepEqual([res.status, res.body.total], [200, 0]);
  assert.equal((await t.client().post('/auth/login', { identifier: { a: 1 }, password: { b: 1 } })).status, 422);
  assert.equal((await admin.get('/admin/users?q=%25')).body.total, 0, 'wildcards are escaped');
});

test('repeated logins from one place are rate limited', async () => {
  const c = t.client();
  let last;
  for (let i = 0; i < 11; i += 1) last = await c.post('/auth/login', { identifier: 'ghost@example.com', password: 'x' });
  assert.equal(last.status, 429);
});

test('security headers are set', async () => {
  const { headers } = await t.client().get('/public/config');
  assert.match(headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(headers.get('x-powered-by'), null);
});

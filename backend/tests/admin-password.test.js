import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { boot } from './helpers.js';

let t;
before(async () => { t = await boot('admin_password'); });
after(() => t.close());

const NEW = 'Brand-new-pass-1';
const settle = () => new Promise((r) => setTimeout(r, 250));
const ask = (email) => t.client().post('/admin/auth/forgot-password', { email });
const check = (email, otp) => t.client().post('/admin/auth/forgot-password/verify-otp', { email, otp });
const reset = (token, password = NEW, confirm_password = password) => t.client().post('/admin/auth/reset-password', { token, password, confirm_password });
const login = (email, password) => t.client().post('/admin/auth/login', { email, password });
const tokenFor = async (email) => {
  assert.equal((await ask(email)).status, 200);
  await settle();
  return (await check(email, await t.otpFor(email))).body.reset_token;
};

test('staff reset: changes the password once, lifts a lockout, ends sessions and is audited', async () => {
  const admin = await t.newAdmin();
  await t.db.query('UPDATE admin_users SET locked_until = UTC_TIMESTAMP() + INTERVAL 15 MINUTE WHERE email = ?', [admin.email]);
  const token = await tokenFor(admin.email);
  assert.equal((await reset(token, 'weak')).status, 422);
  assert.equal((await reset(token, NEW, 'Different-pass-1')).status, 422);
  assert.equal((await reset(token)).status, 200);
  assert.equal((await reset(token, 'Brand-new-pass-2')).status, 400, 'single use');
  assert.equal((await admin.get('/admin/auth/me')).status, 401, 'old session');
  assert.equal((await login(admin.email, 'admin-pass-123')).status, 401);
  assert.equal((await login(admin.email, NEW)).status, 200);
  assert.ok(await t.db.one("SELECT id FROM activity_logs WHERE action = 'admin.password_reset'"));
});

test('replies do not reveal who is staff, and only active staff get an email', async () => {
  const admin = await t.newAdmin();
  const inactive = await t.newAdmin('support');
  await t.db.query("UPDATE admin_users SET status = 'inactive' WHERE email = ?", [inactive.email]);
  const replies = await Promise.all([admin.email, inactive.email, 'nobody@example.com'].map(ask));
  for (const r of replies) assert.deepEqual([r.status, r.body], [200, replies[0].body]);
  await settle();
  await t.otpFor(admin.email);
  await assert.rejects(t.otpFor(inactive.email));
  await assert.rejects(t.otpFor('nobody@example.com'));
  assert.equal((await ask('nobody@example.com')).body.error.code, 'OTP_COOLDOWN');
});

test('an owner and staff member with the same email cannot reset each other', async () => {
  const admin = await t.newAdmin();
  const owner = await t.newUser({ email: admin.email });
  await t.client().post('/auth/forgot-password', { email: admin.email });
  await settle();
  const otp = await t.otpFor(admin.email);
  assert.equal((await check(admin.email, otp)).status, 400, 'owner code on the staff route');
  const ownerToken = (await t.client().post('/auth/forgot-password/verify-otp', { email: admin.email, otp })).body.reset_token;
  assert.ok(ownerToken);
  assert.equal((await reset(ownerToken)).status, 400, 'owner token on the staff route');
  const staffToken = await tokenFor(admin.email);
  assert.equal((await t.client().post('/auth/reset-password', { token: staffToken, password: NEW, confirm_password: NEW })).status, 400, 'staff token on the owner route');
  assert.equal((await reset(staffToken)).status, 200);
  assert.equal((await owner.get('/auth/me')).status, 200, 'the owner stays signed in');
});

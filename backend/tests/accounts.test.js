import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { boot } from './helpers.js';

let t;
before(async () => { t = await boot('accounts'); });
after(() => t.close());

const outbox = async (to) => {
  await new Promise((r) => setTimeout(r, 250));
  const dir = path.join(t.storage, 'outbox');
  const mails = await Promise.all((await fs.readdir(dir)).sort().map(async (f) => JSON.parse(await fs.readFile(path.join(dir, f)))));
  return mails.filter((m) => m.to === to);
};
const tokenIn = (mail) => mail.text.match(/#([\w-]+)/)[1];

test('registration verifies the email, trims the details and signs the person in', async () => {
  const c = t.client();
  const details = t.person({ mobile: ' 9811122333 ' });
  const res = await t.register(details, c);
  assert.equal(res.status, 201);
  assert.equal(res.body.user.mobile, '9811122333');
  assert.equal(res.body.user.password_hash, undefined);
  assert.ok(res.body.user.email_verified_at);
  assert.equal((await c.get('/auth/me')).body.user.email, details.email);
  assert.equal((await c.get('/dashboard')).status, 200);
  assert.equal((await t.client().get('/dashboard')).status, 401);
});

const past = (email, column, seconds) => t.db.query(`UPDATE email_otps SET ${column} = UTC_TIMESTAMP() - INTERVAL ? SECOND WHERE email = ?`, [seconds, email]);
const wrong = (otp) => (otp === '000000' ? '111111' : '000000');

test('an account cannot be created without a verified email', async () => {
  const c = t.client();
  const a = t.person();
  const b = t.person();
  assert.equal((await c.post('/auth/register', a)).status, 422);
  assert.equal((await c.post('/auth/register', { ...a, verification_token: 'x'.repeat(43) })).status, 400);
  await c.post('/auth/register/request-otp', a);
  const { verification_token: token } = (await c.post('/auth/register/verify-otp', { email: a.email, otp: await t.otpFor(a.email) })).body;
  assert.equal((await c.post('/auth/register', { ...b, verification_token: token })).status, 400, 'token of another email');
  assert.equal((await c.post('/auth/reset-password', { token, password: 'Brand-new-pass-1', confirm_password: 'Brand-new-pass-1' })).status, 400, 'token of another purpose');
  const taken = await t.newUser();
  assert.equal((await c.post('/auth/register', { ...a, mobile: taken.details.mobile, verification_token: token })).status, 409);
  assert.equal((await c.post('/auth/register', { ...a, verification_token: token })).status, 201, 'the token survives a failed attempt');
  assert.equal((await c.post('/auth/register', { ...a, email: b.email, verification_token: token })).status, 400, 'single use');
});

test('OTP rules: hashed, expiring, single use, limited attempts and resends', async () => {
  const c = t.client();
  const a = t.person();
  const verify = (otp) => c.post('/auth/register/verify-otp', { email: a.email, otp });
  assert.equal((await c.post('/auth/register/resend-otp', { email: a.email })).status, 400);
  const asked = await c.post('/auth/register/request-otp', a);
  const first = await t.otpFor(a.email);
  assert.ok(!JSON.stringify(asked.body).includes(first));
  assert.ok(!JSON.stringify(await t.db.query('SELECT * FROM email_otps')).includes(`"${first}"`));
  const early = await c.post('/auth/register/resend-otp', { email: a.email });
  assert.deepEqual([early.status, early.body.error.code, early.body.error.retry_after > 50], [429, 'OTP_COOLDOWN', true]);
  await past(a.email, 'expires_at', 1);
  assert.equal((await verify(first)).body.error.code, 'OTP_EXPIRED');
  await past(a.email, 'sent_at', 61);
  assert.equal((await c.post('/auth/register/resend-otp', { email: a.email })).status, 200);
  const second = await t.otpFor(a.email);
  if (first !== second) assert.equal((await verify(first)).body.error.code, 'OTP_INCORRECT');
  for (let i = 0; i < 5; i += 1) await verify(wrong(second));
  assert.equal((await verify(second)).body.error.code, 'OTP_LOCKED');
  for (let i = 0; i < 3; i += 1) { await past(a.email, 'sent_at', 61); assert.equal((await c.post('/auth/register/resend-otp', { email: a.email })).status, 200); }
  await past(a.email, 'sent_at', 61);
  assert.equal((await c.post('/auth/register/resend-otp', { email: a.email })).body.error.code, 'OTP_LIMIT');
  const last = await t.otpFor(a.email);
  assert.equal((await c.post('/auth/forgot-password/verify-otp', { email: a.email, otp: last })).status, 400, 'other purpose');
  assert.equal((await verify(last)).status, 200);
  assert.equal((await verify(last)).status, 400);
});

test('registration validates every field', async () => {
  const bad = { full_name: 'A', email: 'nope', mobile: '12345', address_line: 'x', state_id: '', city_id: 'Atlantis', pincode: '0123', password: 'short' };
  const res = await t.client().post('/auth/register', bad);
  assert.equal(res.status, 422);
  for (const f of Object.keys(bad)) assert.ok(res.body.error.fields[f], `missing error for ${f}`);
});

test('duplicate email and mobile are refused', async () => {
  const u = await t.newUser();
  assert.equal((await t.client().post('/auth/register/request-otp', t.person({ email: u.details.email.toUpperCase() }))).status, 409);
  const dup = await t.client().post('/auth/register/request-otp', t.person({ mobile: u.details.mobile }));
  assert.equal(dup.status, 409);
  assert.ok(dup.body.error.fields.mobile);
});

test('login works by email or mobile, and logout ends the session', async () => {
  const u = await t.newUser();
  for (const identifier of [u.details.email, `+91${u.details.mobile}`]) {
    const c = t.client();
    assert.equal((await t.login(c, { identifier, password: u.details.password, email: u.details.email })).body.user.id, u.id);
    assert.equal((await c.get('/dashboard')).status, 200);
  }
  const stolen = u.cookie();
  assert.equal((await u.post('/auth/logout')).status, 204);
  const thief = t.client();
  thief.useCookie(stolen);
  assert.equal((await thief.get('/auth/me')).status, 401);
});

test('login needs the emailed OTP: nothing opens before it, and the reply reveals neither the code nor the address', async () => {
  const u = await t.newUser();
  const c = t.client();
  const sentBefore = (await outbox(u.details.email)).length;
  assert.equal((await c.post('/auth/login', { identifier: u.details.email, password: 'wrong' })).status, 401);
  assert.equal((await outbox(u.details.email)).length, sentBefore, 'no OTP for a wrong password');
  const asked = await c.post('/auth/login', { identifier: u.details.email, password: u.details.password });
  const mail = (await outbox(u.details.email)).at(-1);
  const otp = await t.otpFor(u.details.email);
  assert.deepEqual([asked.status, asked.body.otp_required, asked.body.user, asked.body.expires_in, asked.body.resend_after], [200, true, undefined, 300, 60]);
  assert.ok(!JSON.stringify([asked.body, asked.headers.getSetCookie()]).includes(otp));
  assert.ok(!JSON.stringify(asked.body).includes(u.details.email));
  assert.match(asked.headers.getSetCookie()[0], /^pn_user_login=.*HttpOnly.*SameSite=Lax/i);
  assert.match(mail.subject, /login/i);
  assert.match(mail.text, /expires in 5 minutes/);
  for (const url of ['/auth/me', '/dashboard', '/vehicles', '/payments']) assert.equal((await c.get(url)).status, 401, url);
  const forged = t.client();
  forged.useCookie(c.cookie().replace('pn_user_login=', 'pn_user='));
  assert.equal((await forged.get('/auth/me')).status, 401, 'the login token is not a session');
  for (const [body, status] of [[{ otp: wrong(otp) }, 400], [{}, 422], [{ otp: '12' }, 422]]) assert.equal((await c.post('/auth/login/verify-otp', body)).status, status);
  assert.equal((await c.get('/dashboard')).status, 401);
  const stranger = t.client();
  assert.equal((await stranger.post('/auth/login/verify-otp', { otp })).body.error.code, 'LOGIN_EXPIRED', 'another browser');
  const done = await c.post('/auth/login/verify-otp', { otp });
  assert.deepEqual([done.status, done.body.user.id, (await c.get('/dashboard')).status], [200, u.id, 200]);
  assert.ok(!c.cookie().includes('pn_user_login'));
  assert.equal((await c.post('/auth/logout')).status, 204);
  assert.equal((await c.get('/dashboard')).status, 401);
});

test('login OTP: single use, expiring, limited attempts, resend cooldown, replaced by a newer login', async () => {
  const u = await t.newUser();
  const c = t.client();
  const start = (client) => client.post('/auth/login', { identifier: u.details.email, password: u.details.password });
  const verify = (client, otp) => client.post('/auth/login/verify-otp', { otp });
  const code = async (res) => (await res).body.error?.code;
  await start(c);
  const first = await t.otpFor(u.details.email);
  assert.equal(await code(c.post('/auth/login/resend-otp')), 'OTP_COOLDOWN');
  await past(u.details.email, 'expires_at', 1);
  assert.equal(await code(verify(c, first)), 'OTP_EXPIRED');
  assert.equal((await c.get('/dashboard')).status, 401);
  await past(u.details.email, 'sent_at', 61);
  assert.equal((await c.post('/auth/login/resend-otp')).status, 200);
  await outbox(u.details.email);
  const second = await t.otpFor(u.details.email);
  if (first !== second) assert.equal(await code(verify(c, first)), 'OTP_INCORRECT', 'a resend replaces the code');
  for (let i = 0; i < 5; i += 1) await verify(c, wrong(second));
  assert.equal(await code(verify(c, second)), 'OTP_LOCKED');

  const other = t.client();
  assert.equal((await start(other)).status, 200, 'a new login does not wait for the cooldown');
  await outbox(u.details.email);
  const third = await t.otpFor(u.details.email);
  assert.equal(await code(verify(c, third)), 'LOGIN_EXPIRED', 'the older login cannot use the newer code');
  assert.equal(await code(c.post('/auth/login/resend-otp')), 'LOGIN_EXPIRED');
  const pending = other.cookie();
  const both = await Promise.all([verify(other, third), verify(other, third)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 401], 'one code opens one session');
  const replay = t.client();
  replay.useCookie(pending);
  assert.equal(await code(verify(replay, third)), 'LOGIN_EXPIRED');

  for (let i = 0; i < 5; i += 1) assert.equal((await start(t.client())).status, 200, 'completed logins do not count');
  assert.equal(await code(start(t.client())), 'OTP_LIMIT');
});

test('a login whose OTP email cannot be sent says so, signs nobody in, and can be tried again at once', async () => {
  const u = await t.newUser();
  const c = t.client();
  const dir = path.join(t.storage, 'outbox');
  await fs.rename(dir, `${dir}-kept`);
  await fs.writeFile(dir, '');
  const { error } = console;
  console.error = () => {};
  try {
    const failed = await c.post('/auth/login', { identifier: u.details.email, password: u.details.password });
    assert.deepEqual([failed.status, failed.body.error.code, c.cookie()], [503, 'EMAIL_FAILED', '']);
  } finally {
    console.error = error;
    await fs.rm(dir);
    await fs.rename(`${dir}-kept`, dir);
  }
  assert.equal((await t.login(c, u.details)).status, 200);
});

test('login OTP belongs to one account, purpose and password', async () => {
  const [a, b] = [await t.newUser(), await t.newUser()];
  const [ca, cb] = [t.client(), t.client()];
  const start = (c, u) => c.post('/auth/login', { identifier: u.details.email, password: u.details.password });
  await start(ca, a);
  await start(cb, b);
  const [otpA, otpB] = [await t.otpFor(a.details.email), await t.otpFor(b.details.email)];
  if (otpA !== otpB) assert.equal((await ca.post('/auth/login/verify-otp', { otp: otpB })).status, 400, 'code of another account');
  assert.equal((await ca.post('/auth/forgot-password/verify-otp', { email: a.details.email, otp: otpA })).status, 400, 'other purpose');
  assert.equal((await ca.post('/admin/auth/login/verify-otp', { otp: otpA })).status, 401, 'staff login');
  await a.post('/auth/change-password', { current_password: a.details.password, new_password: 'Another-pass-1', confirm_password: 'Another-pass-1' });
  assert.equal((await ca.post('/auth/login/verify-otp', { otp: otpA })).status, 401, 'a password change ends pending logins');
  await t.db.query("UPDATE users SET status = 'suspended' WHERE id = ?", [b.id]);
  assert.equal((await cb.post('/auth/login/verify-otp', { otp: otpB })).body.error.code, 'ACCOUNT_DISABLED');
  assert.equal((await cb.get('/auth/me')).status, 401);
});

test('staff of every role log in with a password alone, and no OTP is made or sent', async () => {
  for (const role of ['super_admin', 'operations', 'finance', 'support']) {
    const { email } = await t.newAdmin(role);
    const c = t.client();
    for (const wrongLogin of [{ email, password: 'wrong' }, { email: 'nobody@example.com', password: 'admin-pass-123' }]) {
      assert.equal((await c.post('/admin/auth/login', wrongLogin)).body.error.code, 'INVALID_LOGIN');
      assert.equal((await c.get('/admin/overview')).status, 401);
    }
    const res = await c.post('/admin/auth/login', { email, password: 'admin-pass-123' });
    assert.deepEqual([res.status, res.body.admin.role, res.body.otp_required], [200, role, undefined]);
    assert.match(res.headers.getSetCookie()[0], /^pn_admin=.*HttpOnly.*SameSite=Lax/i);
    assert.equal((await c.get('/admin/overview')).status, 200);
    assert.equal((await c.get('/dashboard')).status, 401, 'not an owner session');
    assert.equal((await outbox(email)).length, 0);
    assert.equal(await t.db.one('SELECT id FROM email_otps WHERE email = ?', [email]), null);
    assert.ok((await t.db.one('SELECT last_login_at FROM admin_users WHERE email = ?', [email])).last_login_at);
    assert.equal((await c.post('/admin/auth/logout')).status, 204);
    assert.equal((await c.get('/admin/overview')).status, 401);
  }
  const { email } = await t.newAdmin('support');
  await t.db.query("UPDATE admin_users SET status = 'inactive' WHERE email = ?", [email]);
  assert.equal((await t.client().post('/admin/auth/login', { email, password: 'admin-pass-123' })).body.error.code, 'ACCOUNT_DISABLED');
});

test('an owner cannot skip the OTP by posing as staff', async () => {
  const u = await t.newUser();
  const { email, password } = u.details;
  const c = t.client();
  assert.equal((await c.post('/admin/auth/login', { email, password })).status, 401, 'owner details on the staff login');
  const claims = { role: 'super_admin', is_admin: true, type: 'admin', otp_required: false, admin: { id: 1 } };
  const asked = await c.post('/auth/login', { identifier: email, password, ...claims });
  assert.deepEqual([asked.status, asked.body.otp_required, asked.body.user], [200, true, undefined]);
  for (const url of ['/dashboard', '/admin/overview', '/admin/auth/me']) assert.equal((await c.get(url)).status, 401, url);
  // The same email and password as a staff account still opens an owner account only through its OTP.
  const staff = await t.newAdmin('super_admin');
  const both = await t.newUser({ email: staff.email });
  const d = t.client();
  assert.equal((await d.post('/auth/login', { identifier: staff.email, password: both.details.password })).body.otp_required, true);
  assert.equal((await d.get('/dashboard')).status, 401);
  assert.equal((await staff.get('/dashboard')).status, 401, 'a staff session does not open an owner account');
  assert.equal((await c.post('/admin/auth/login/verify-otp', { otp: '000000' })).status, 401, 'the staff OTP step is gone');
});

test('five wrong passwords lock the account', async () => {
  const u = await t.newUser();
  for (let i = 0; i < 5; i += 1) assert.equal((await t.client().post('/auth/login', { identifier: u.details.email, password: 'wrong' })).status, 401);
  const res = await t.client().post('/auth/login', { identifier: u.details.email, password: u.details.password });
  assert.equal(res.body.error.code, 'ACCOUNT_LOCKED');
});

test('password reset: single use, ends sessions, reveals nothing about unknown emails', async () => {
  const u = await t.newUser();
  const known = await t.client().post('/auth/forgot-password', { email: u.details.email });
  const unknown = await t.client().post('/auth/forgot-password', { email: 'nobody@example.com' });
  assert.deepEqual(known.body, unknown.body);
  await outbox(u.details.email);
  assert.equal((await outbox('nobody@example.com')).length, 0);
  const check = (email, otp) => t.client().post('/auth/forgot-password/verify-otp', { email, otp });
  const otp = await t.otpFor(u.details.email);
  assert.deepEqual((await check(u.details.email, wrong(otp))).body.error.code, 'OTP_INCORRECT');
  assert.equal((await t.client().post('/auth/forgot-password', { email: 'nobody@example.com' })).body.error.code, 'OTP_COOLDOWN');
  const token = (await check(u.details.email, otp)).body.reset_token;
  assert.equal((await t.client().post('/auth/reset-password', { token, password: 'Brand-new-pass-1', confirm_password: 'Brand-new-pass-1' })).status, 200);
  assert.equal((await t.client().post('/auth/reset-password', { token, password: 'Brand-new-pass-2', confirm_password: 'Brand-new-pass-2' })).status, 400);
  assert.equal((await u.get('/auth/me')).status, 401);
  assert.equal((await t.client().post('/auth/login', { identifier: u.details.email, password: 'Brand-new-pass-1' })).status, 200);
  assert.equal((await t.client().post('/auth/login', { identifier: u.details.email, password: u.details.password })).status, 401);
});

test('email verification link, for an address changed later', async () => {
  const u = await t.newUser();
  await t.db.query('UPDATE users SET email_verified_at = NULL WHERE id = ?', [u.id]);
  await u.post('/auth/resend-verification');
  const mail = (await outbox(u.details.email)).find((m) => m.subject.includes('Confirm'));
  assert.equal((await t.client().post('/auth/verify-email', { token: tokenIn(mail) })).status, 200);
  assert.ok((await u.get('/auth/me')).body.user.email_verified_at);
});

test('changing the password keeps this device and signs out others', async () => {
  const u = await t.newUser();
  const other = t.client();
  assert.equal((await t.login(other, u.details)).status, 200);
  assert.equal((await u.post('/auth/change-password', { current_password: 'nope', new_password: 'Another-pass-1', confirm_password: 'Another-pass-1' })).status, 422);
  assert.equal((await u.post('/auth/change-password', { current_password: u.details.password, new_password: 'Another-pass-1', confirm_password: 'Another-pass-1' })).status, 200);
  assert.equal((await u.get('/auth/me')).status, 200);
  assert.equal((await other.get('/auth/me')).status, 401);
});

test('cross-site requests are refused', async () => {
  const u = await t.newUser();
  assert.equal((await u.post('/auth/logout', undefined, { 'X-Requested-With': '' })).status, 403);
  assert.equal((await u.post('/auth/logout', undefined, { Origin: 'https://evil.example' })).status, 403);
});

test('multiple vehicles, plate normalisation and duplicates', async () => {
  const u = await t.newUser();
  const a = await t.newVehicle(u, { registration_number: 'dl-1c ab 1234' });
  assert.equal(a.registration_number, 'DL1CAB1234');
  await t.newVehicle(u, { registration_number: '22BH1234AA', vehicle_type: 'suv' });
  assert.equal((await u.get('/vehicles')).body.items.length, 2);
  const other = await t.newUser();
  const plate = { vehicle_type: 'car', brand: 'A', model: 'B', colour: 'Red' };
  assert.equal((await other.post('/vehicles', { ...plate, registration_number: 'DL 1C AB 1234' })).status, 409);
  assert.equal((await other.post('/vehicles', { ...plate, registration_number: 'HELLO' })).status, 422);
});

test('an unpaid vehicle can be edited, toggled and deleted, and frees its plate', async () => {
  const u = await t.newUser();
  const v = await t.newVehicle(u, { registration_number: 'KA05MN4321' });
  assert.equal((await u.patch(`/vehicles/${v.id}`, { colour: 'Pearl White' })).body.vehicle.colour, 'Pearl White');
  assert.equal((await u.post(`/vehicles/${v.id}/deactivate`)).body.vehicle.status, 'inactive');
  assert.equal((await u.post(`/vehicles/${v.id}/activate`)).body.vehicle.status, 'active');
  assert.equal((await u.del(`/vehicles/${v.id}`)).status, 204);
  await t.newVehicle(u, { registration_number: 'KA05MN4321' });
});

test('image upload is re-encoded, private, and rejects non-images', async () => {
  const u = await t.newUser();
  const v = await t.newVehicle(u);
  const jpeg = await sharp({ create: { width: 60, height: 40, channels: 3, background: 'navy' } }).withExif({ IFD0: { Copyright: 'SECRETGPS' } }).jpeg().toBuffer();
  const form = (data, type) => { const f = new FormData(); f.set('image', new Blob([data], { type }), 'x.jpg'); return f; };
  assert.equal((await u.put(`/vehicles/${v.id}/image`, form(jpeg, 'image/jpeg'))).status, 200);
  const img = await u.get(`/vehicles/${v.id}/image`);
  assert.equal(img.headers.get('content-type'), 'image/webp');
  assert.ok(!img.body.includes('SECRETGPS'));
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
  assert.equal((await u.put(`/vehicles/${v.id}/image`, form(svg, 'image/jpeg'))).status, 400);
  assert.equal((await u.put(`/vehicles/${v.id}/image`, form(Buffer.alloc(6 * 1024 * 1024), 'image/jpeg'))).status, 422);
  assert.equal((await (await t.newUser()).get(`/vehicles/${v.id}/image`)).status, 404);
});

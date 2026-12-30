import { one, query, transaction } from '../config/db.js';
import { COOKIE } from '../middleware/auth.js';
import { byUser, record } from '../services/activityService.js';
import * as account from '../services/accountService.js';
import { cookieOptions, createSession, deleteAllSessions, deleteSession } from '../services/sessionService.js';
import { consumeOtpToken, OTP_TIMING, otpWasRequested, verifyOtp } from '../services/otpService.js';
import { AppError, badRequest, conflict } from '../utils/errors.js';
import { signInMobile } from '../validators/common.js';

const PROFILE = ['id', 'full_name', 'display_name', 'email', 'email_verified_at', 'mobile', 'alt_mobile', 'address_line', 'city', 'state', 'pincode', 'name_visibility', 'call_mode', 'notify_email', 'notify_sms', 'notify_whatsapp', 'created_at'];
const FLAGS = ['notify_email', 'notify_sms', 'notify_whatsapp'];
const present = (u) => Object.fromEntries(PROFILE.map((k) => [k, FLAGS.includes(k) ? Boolean(u[k]) : u[k]]));
const load = (id) => one('SELECT * FROM users WHERE id = ?', [id]);

async function signIn(req, res, id) {
  const { token, cookie } = await createSession('user', id, req);
  res.cookie(COOKIE.user, token, cookie);
}

async function findPlace(f) {
  const place = await one(
    'SELECT s.name AS state, c.name AS city FROM cities c JOIN states s ON s.id = c.state_id WHERE c.id = ? AND s.id = ?',
    [f.city_id, f.state_id]);
  if (!place) {
    const message = 'Select the state and city again';
    throw new AppError(422, 'VALIDATION_FAILED', message, { fields: { state_id: message } });
  }
  return place;
}

async function refuseDuplicates({ email, mobile }) {
  const taken = (field, message) => conflict(message, 'DUPLICATE', { fields: { [field]: message } });
  if (await one('SELECT id FROM users WHERE email = ?', [email])) throw taken('email', 'An account with this email already exists.');
  if (mobile && await one('SELECT id FROM users WHERE mobile = ?', [mobile])) throw taken('mobile', 'An account with this mobile number already exists.');
}

/** Step 1: checks every detail, then emails an OTP. No account exists until the email is verified. */
export async function requestRegistrationOtp(req, res) {
  await findPlace(req.valid.body);
  await refuseDuplicates(req.valid.body);
  await account.sendRegistrationOtp(req.valid.body.email);
  res.json({ message: 'We sent a 6-digit OTP to your email address.', ...OTP_TIMING });
}
export async function resendRegistrationOtp(req, res) {
  const { email } = req.valid.body;
  if (!(await otpWasRequested('registration', email))) throw badRequest('Please fill in the registration form again.', 'OTP_NOT_REQUESTED');
  await refuseDuplicates({ email });
  await account.sendRegistrationOtp(email);
  res.json({ message: 'We sent a new OTP to your email address.', ...OTP_TIMING });
}
/** Step 2: a correct OTP returns the token that step 3 needs. */
export async function verifyRegistrationOtp(req, res) {
  res.json({ verification_token: await verifyOtp('registration', req.valid.body.email, req.valid.body.otp) });
}

/** Step 3: creates the account. The person then logs in. */
export async function register(req, res) {
  const { password, confirm_password: _confirmed, verification_token: token, ...f } = req.valid.body;
  const place = await findPlace(f);
  const hash = await account.hashPassword(password);
  const insertId = await transaction(async (db) => {
    if ((await consumeOtpToken('registration', token, db)) !== f.email) throw badRequest('Verify this email address first.', 'VERIFICATION_EXPIRED');
    const result = await query(
      'INSERT INTO users (full_name, email, email_verified_at, mobile, alt_mobile, password_hash, address_line, city, state, pincode, state_id, city_id) VALUES (?,?,UTC_TIMESTAMP(),?,?,?,?,?,?,?,?,?)',
      [f.full_name, f.email, f.mobile, f.alt_mobile, hash, f.address_line, place.city, place.state, f.pincode, f.state_id, f.city_id], db);
    return result.insertId;
  });
  await record({ actorType: 'user', actorId: insertId, action: 'user.registered', entityType: 'user', entityId: insertId, ip: req.ip });
  const user = await load(insertId);
  res.status(201).json({ message: 'Email verified successfully. Your account has been created.', user: present(user) });
}

export async function login(req, res) {
  const { identifier, password } = req.valid.body;
  const phone = signInMobile.safeParse(identifier);
  const user = phone.success
    ? await one('SELECT * FROM users WHERE mobile = ?', [phone.data])
    : await one('SELECT * FROM users WHERE email = ?', [identifier.toLowerCase()]);
  await account.authenticate('users', user, password);
  await signIn(req, res, user.id);
  await record({ actorType: 'user', actorId: user.id, action: 'user.login', entityType: 'user', entityId: user.id, ip: req.ip });
  res.json({ user: present(user) });
}

export async function logout(req, res) {
  await deleteSession(req.sessionId);
  res.clearCookie(COOKIE.user, cookieOptions).status(204).end();
}
export async function logoutAll(req, res) {
  await deleteAllSessions('user', req.user.id);
  res.clearCookie(COOKIE.user, cookieOptions).status(204).end();
}

export async function forgotPassword(req, res) {
  await account.sendPasswordResetOtp(req.valid.body.email);
  res.json({ message: 'If an account uses that email, a 6-digit OTP is on its way.', ...OTP_TIMING });
}
export async function verifyResetOtp(req, res) {
  res.json({ reset_token: await verifyOtp('password_reset', req.valid.body.email, req.valid.body.otp) });
}
export async function resetPassword(req, res) {
  const id = await account.resetPassword(req.valid.body.token, req.valid.body.password);
  await record({ actorType: 'user', actorId: id, action: 'user.password_reset', entityType: 'user', entityId: id, ip: req.ip });
  res.json({ message: 'Your password has been changed successfully.' });
}
export async function verifyEmail(req, res) {
  await account.verifyEmail(req.valid.body.token);
  res.json({ message: 'Your email address is confirmed.' });
}
export async function resendVerification(req, res) {
  if (!req.user.email_verified_at) await account.sendTokenEmail(req.user, 'email_verify');
  res.json({ message: 'We sent a new confirmation link.' });
}

export const me = (req, res) => res.json({ user: present(req.user) });

export async function updateProfile(req, res) {
  const f = req.valid.body;
  await query('UPDATE users SET full_name = ?, mobile = ?, alt_mobile = ?, address_line = ?, city = ?, state = ?, pincode = ? WHERE id = ?',
    [f.full_name, f.mobile, f.alt_mobile, f.address_line, f.city, f.state, f.pincode, req.user.id]);
  // Cards that have not been printed yet should go to the new address.
  await query("UPDATE courier_orders SET customer_name = ?, phone = ?, address_line = ?, city = ?, state = ?, pincode = ? WHERE user_id = ? AND status IN ('pending','processing')",
    [f.full_name, f.mobile, f.address_line, f.city, f.state, f.pincode, req.user.id]);
  await record({ ...byUser(req), action: 'user.profile_updated', entityType: 'user', entityId: req.user.id });
  res.json({ user: present(await load(req.user.id)) });
}

export async function updatePreferences(req, res) {
  const f = req.valid.body;
  await query('UPDATE users SET display_name = ?, name_visibility = ?, call_mode = ?, notify_email = ?, notify_sms = ?, notify_whatsapp = ? WHERE id = ?',
    [f.display_name, f.name_visibility, f.call_mode, f.notify_email, f.notify_sms, f.notify_whatsapp, req.user.id]);
  await record({ ...byUser(req), action: 'user.preferences_updated', entityType: 'user', entityId: req.user.id, metadata: { call_mode: f.call_mode } });
  res.json({ user: present(await load(req.user.id)) });
}

export async function changePassword(req, res) {
  await account.changePassword('user', req.user.id, req.valid.body.current_password, req.valid.body.new_password, req.sessionId);
  await record({ ...byUser(req), action: 'user.password_changed', entityType: 'user', entityId: req.user.id });
  res.json({ message: 'Password changed. Other devices were signed out.' });
}

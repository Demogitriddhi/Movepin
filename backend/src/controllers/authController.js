import { one, query } from '../config/db.js';
import { COOKIE } from '../middleware/auth.js';
import { byUser, record } from '../services/activityService.js';
import * as account from '../services/accountService.js';
import { cookieOptions, createSession, deleteAllSessions, deleteSession } from '../services/sessionService.js';
import { signInMobile } from '../validators/common.js';

const PROFILE = ['id', 'full_name', 'display_name', 'email', 'email_verified_at', 'mobile', 'alt_mobile', 'address_line', 'city', 'state', 'pincode', 'name_visibility', 'call_mode', 'notify_email', 'notify_sms', 'notify_whatsapp', 'created_at'];
const FLAGS = ['notify_email', 'notify_sms', 'notify_whatsapp'];
const present = (u) => Object.fromEntries(PROFILE.map((k) => [k, FLAGS.includes(k) ? Boolean(u[k]) : u[k]]));
const load = (id) => one('SELECT * FROM users WHERE id = ?', [id]);

async function signIn(req, res, id) {
  const { token, cookie } = await createSession('user', id, req);
  res.cookie(COOKIE.user, token, cookie);
}

export async function register(req, res) {
  const { password, confirm_password: _confirmed, ...f } = req.valid.body;
  const hash = await account.hashPassword(password);
  const { insertId } = await query(
    'INSERT INTO users (full_name, email, mobile, alt_mobile, password_hash, address_line, city, state, pincode) VALUES (?,?,?,?,?,?,?,?,?)',
    [f.full_name, f.email, f.mobile, f.alt_mobile, hash, f.address_line, f.city, f.state, f.pincode]);
  await record({ actorType: 'user', actorId: insertId, action: 'user.registered', entityType: 'user', entityId: insertId, ip: req.ip });
  const user = await load(insertId);
  account.sendTokenEmailInBackground(user, 'email_verify');
  await signIn(req, res, insertId);
  res.status(201).json({ user: present(user) });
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
  const user = await one("SELECT * FROM users WHERE email = ? AND status = 'active'", [req.valid.body.email]);
  if (user) account.sendTokenEmailInBackground(user, 'password_reset');
  res.json({ message: 'If an account uses that email, a reset link is on its way.' });
}
export async function resetPassword(req, res) {
  const id = await account.resetPassword(req.valid.body.token, req.valid.body.password);
  await record({ actorType: 'user', actorId: id, action: 'user.password_reset', entityType: 'user', entityId: id, ip: req.ip });
  res.json({ message: 'Your password was changed. Please log in.' });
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

import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { one, query, transaction } from '../config/db.js';
import { AppError, badRequest, forbidden, unavailable } from '../utils/errors.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { minutesFromNow } from '../utils/dates.js';
import { mailAvailable, sendMail } from './mailService.js';
import { record } from './activityService.js';
import { sendLoginOtpEmail, sendPasswordResetOtpEmail, sendRegistrationOtpEmail } from './otpEmails.js';
import { cancelOtp, consumeOtpToken, finishLogin, issueOtp, loginEmail } from './otpService.js';
import { createSession, deleteAllSessions } from './sessionService.js';
import { log } from '../utils/logger.js';
import { isTest } from '../config/env.js';

const ROUNDS = isTest ? 4 : 12;
export const hashPassword = (password) => bcrypt.hash(password, ROUNDS);
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', ROUNDS);
const LOCK_AFTER = 5;

/** Checks a password with lockout. The same error and similar timing cover unknown accounts. */
export async function authenticate(table, account, password) {
  const wrong = new AppError(401, 'INVALID_LOGIN', 'The email, mobile number or password is incorrect.');
  if (!account) {
    await bcrypt.compare(password, DUMMY_HASH);
    throw wrong;
  }
  if (account.locked_until > new Date()) throw new AppError(429, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again in 15 minutes or reset your password.');
  if (!(await bcrypt.compare(password, account.password_hash))) {
    // locked_until is assigned first: MySQL evaluates SET left to right.
    await query(
      `UPDATE ${table} SET locked_until = IF(failed_logins + 1 >= ?, UTC_TIMESTAMP() + INTERVAL 15 MINUTE, NULL), failed_logins = IF(failed_logins + 1 >= ?, 0, failed_logins + 1) WHERE id = ?`,
      [LOCK_AFTER, LOCK_AFTER, account.id]);
    throw wrong;
  }
  if (account.status !== 'active') throw forbidden('This account is not active. Please contact support.', 'ACCOUNT_DISABLED');
  await query(`UPDATE ${table} SET failed_logins = 0, locked_until = NULL WHERE id = ?`, [account.id]);
}

export async function changePassword(type, id, current, next, sessionId) {
  const table = type === 'admin' ? 'admin_users' : 'users';
  const account = await one(`SELECT password_hash FROM ${table} WHERE id = ?`, [id]);
  if (!(await bcrypt.compare(current, account.password_hash))) {
    throw new AppError(422, 'VALIDATION_FAILED', 'Your current password is incorrect.', { fields: { current_password: 'Your current password is incorrect.' } });
  }
  await query(`UPDATE ${table} SET password_hash = ? WHERE id = ?`, [await hashPassword(next), id]);
  await deleteAllSessions(type, id, { except: sessionId });
}

const EMAILS = {
  email_verify: { minutes: 2880, path: '/verify-email', subject: 'Confirm your email address', body: 'Confirm this address so we can send you alerts about your vehicles. The link expires in 48 hours.', label: 'Confirm email' },
};

export async function sendTokenEmail(user, purpose) {
  const mail = EMAILS[purpose];
  const token = randomToken(32);
  await query('DELETE FROM auth_tokens WHERE user_id = ? AND purpose = ?', [user.id, purpose]);
  await query('INSERT INTO auth_tokens (user_id, purpose, token_hash, expires_at) VALUES (?,?,?,?)', [user.id, purpose, sha256(token), minutesFromNow(mail.minutes)]);
  // The token sits in the URL fragment, which browsers never send to servers or in Referer headers.
  await sendMail({ to: user.email, subject: mail.subject, body: mail.body, actionLabel: mail.label, actionUrl: `${env.PUBLIC_APP_URL}${mail.path}#${token}` });
}

/** Waits for the email, so the person learns at once if it could not be sent. */
async function sendOtp(purpose, email, send, login) {
  const code = await issueOtp(purpose, email, login);
  try {
    await send(email, code);
  } catch (error) {
    log.error('OTP email failed', { purpose, error });
    await cancelOtp(purpose, email, code);
    throw unavailable('We could not send the OTP email. Please try again in a few minutes.', 'EMAIL_FAILED');
  }
}
export const sendRegistrationOtp = (email) => sendOtp('registration', email, sendRegistrationOtpEmail);

/** After a correct password: emails a code and returns the token that ties it to this account and this browser. */
export async function sendLoginOtp(user) {
  const token = `${user.id}.${randomToken(32)}`;
  await sendOtp('login', user.email, sendLoginOtpEmail, { token });
  return token;
}

/** The account may have been suspended, or given another email, since the password was checked. */
async function loginUser(token, email, db) {
  const user = await one("SELECT * FROM users WHERE id = ? AND email = ? AND status = 'active'", [Number(token.split('.')[0]), email], db);
  if (!user) throw forbidden('This account is not active. Please contact support.', 'ACCOUNT_DISABLED');
  return user;
}

export async function resendLoginOtp(token) {
  const email = await loginEmail('login', token);
  await loginUser(token, email);
  await sendOtp('login', email, sendLoginOtpEmail, { token, resend: true });
  return email;
}

async function openSession(type, id, req, db) {
  await query(`UPDATE ${type === 'admin' ? 'admin_users' : 'users'} SET last_login_at = UTC_TIMESTAMP() WHERE id = ?`, [id], db);
  const session = await createSession(type, id, req, db);
  await record({ actorType: type, actorId: id, action: `${type}.login`, entityType: type, entityId: id, ip: req.ip }, db);
  return session;
}

/** An owner is signed in only here, after a correct code. */
export const completeLogin = (token, code, req) =>
  finishLogin('login', token, code, async (email, db) => {
    const user = await loginUser(token, email, db);
    return { user, session: await openSession('user', user.id, req, db) };
  });

/** Staff log in with their password alone. Call it only after `authenticate` has accepted a row of admin_users. */
export const openAdminSession = (id, req) => transaction((db) => openSession('admin', id, req, db));

/** Unknown addresses get a code too, but no email: limits, errors and replies then look the same for everyone. */
export async function sendPasswordResetOtp(email) {
  if (!mailAvailable()) throw unavailable('Email is not available right now. Please try again later.', 'EMAIL_FAILED');
  const code = await issueOtp('password_reset', email);
  const user = await one("SELECT id, email FROM users WHERE email = ? AND status = 'active'", [email]);
  if (user) sendPasswordResetOtpEmail(user.email, code).catch((error) => log.error('password reset OTP email failed', { user: user.id, error }));
}

async function consumeToken(db, token, purpose) {
  const row = await one('SELECT * FROM auth_tokens WHERE token_hash = ? AND purpose = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP() FOR UPDATE', [sha256(token), purpose], db);
  if (!row) throw badRequest('This link has expired or was already used. Please request a new one.', 'INVALID_TOKEN');
  await query('UPDATE auth_tokens SET used_at = UTC_TIMESTAMP() WHERE id = ?', [row.id], db);
  return row.user_id;
}

export async function resetPassword(token, password) {
  const hash = await hashPassword(password);
  return transaction(async (db) => {
    const email = await consumeOtpToken('password_reset', token, db);
    const user = await one("SELECT id FROM users WHERE email = ? AND status = 'active' FOR UPDATE", [email], db);
    if (!user) throw badRequest('Your email verification has expired. Please request a new OTP.', 'VERIFICATION_EXPIRED');
    const userId = user.id;
    await query('UPDATE users SET password_hash = ?, failed_logins = 0, locked_until = NULL, email_verified_at = COALESCE(email_verified_at, UTC_TIMESTAMP()) WHERE id = ?', [hash, userId], db);
    await deleteAllSessions('user', userId, {}, db);
    return userId;
  });
}

export const verifyEmail = (token) =>
  transaction(async (db) => {
    const userId = await consumeToken(db, token, 'email_verify');
    await query('UPDATE users SET email_verified_at = UTC_TIMESTAMP() WHERE id = ?', [userId], db);
    return userId;
  });

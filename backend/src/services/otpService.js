import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { one, query, transaction } from '../config/db.js';
import { hmacHex, randomToken, safeEqual, sha256 } from '../utils/crypto.js';
import { AppError, badRequest } from '../utils/errors.js';

const MINUTE = 60_000;
const CODE_MINUTES = 5;
export const TOKEN_MINUTES = 15;
const RESEND_SECONDS = 60;
const MAX_ATTEMPTS = 5;
const MAX_SENDS_PER_HOUR = 5;

export const OTP_TIMING = { resend_after: RESEND_SECONDS, expires_in: CODE_MINUTES * 60 };

// Keyed, because a plain hash of six digits can be reversed by trying them all. The purpose and email are part
// of the hash, so a code can never be used for another purpose or address.
const hashCode = (purpose, email, code) => hmacHex(env.HASH_SECRET, `otp:${purpose}:${email}:${code}`);
const find = (purpose, email, db) => one('SELECT * FROM email_otps WHERE purpose = ? AND email = ? FOR UPDATE', [purpose, email], db);
const wait = (code, message, ms) => new AppError(429, code, message, { retry_after: Math.max(1, Math.ceil(ms / 1000)) });

const loginExpired = () => new AppError(401, 'LOGIN_EXPIRED', 'This login has expired or was replaced by a newer one. Please log in again.');
const findLogin = (purpose, token, db) => (typeof token === 'string'
  ? one('SELECT * FROM email_otps WHERE token_hash = ? AND purpose = ? AND token_expires_at > ? FOR UPDATE', [sha256(token), purpose, new Date()], db)
  : null);

/**
 * Makes a new code, which replaces any earlier one. The caller emails it; it is never stored or returned to the browser.
 * A login passes the token of its browser. A new login always gets a new code, so only its resends wait for the cooldown.
 */
export const issueOtp = (purpose, email, { token = null, resend = !token } = {}) =>
  transaction(async (db) => {
    await query('INSERT INTO email_otps (purpose, email) VALUES (?,?) ON DUPLICATE KEY UPDATE id = id', [purpose, email], db);
    const row = await find(purpose, email, db);
    const now = Date.now();
    if (token && resend && (row.token_hash !== sha256(token) || row.token_expires_at <= new Date(now))) throw loginExpired();
    const cooling = resend && row.sent_at ? row.sent_at.getTime() + RESEND_SECONDS * 1000 - now : 0;
    if (cooling > 0) throw wait('OTP_COOLDOWN', `An OTP was just sent. You can request another in ${Math.ceil(cooling / 1000)} seconds.`, cooling);
    const windowLeft = row.window_started_at ? row.window_started_at.getTime() + 60 * MINUTE - now : 0;
    if (windowLeft > 0 && row.send_count >= MAX_SENDS_PER_HOUR) throw wait('OTP_LIMIT', `Too many OTP requests. Try again in ${Math.ceil(windowLeft / MINUTE)} minutes.`, windowLeft);
    const code = String(crypto.randomInt(1_000_000)).padStart(6, '0');
    await query(
      `UPDATE email_otps SET code_hash = ?, expires_at = ?, attempts = 0, sent_at = ?, send_count = ?, window_started_at = ?,
        verified_at = NULL, token_hash = ?, token_expires_at = ?, used_at = NULL WHERE id = ?`,
      [hashCode(purpose, email, code), new Date(now + CODE_MINUTES * MINUTE), new Date(now), windowLeft > 0 ? row.send_count + 1 : 1, windowLeft > 0 ? row.window_started_at : new Date(now), token && sha256(token), token && new Date(now + TOKEN_MINUTES * MINUTE), row.id], db);
    return code;
  });

/** The email could not be sent, so the person may ask again without waiting. The hourly limit still counts it. */
export const cancelOtp = (purpose, email, code) =>
  query('UPDATE email_otps SET code_hash = NULL, sent_at = NULL WHERE purpose = ? AND email = ? AND code_hash = ?', [purpose, email, hashCode(purpose, email, code)]);

export const otpWasRequested = async (purpose, email) =>
  Boolean(await one('SELECT id FROM email_otps WHERE purpose = ? AND email = ? AND window_started_at > ?', [purpose, email, new Date(Date.now() - 60 * MINUTE)]));

/** What is wrong with a code, or null. Callers return this from their transaction: throwing would roll back the attempt counter. */
async function codeError(row, code, db) {
  if (!row?.code_hash || row.expires_at <= new Date()) return badRequest('This OTP has expired. Please request a new one.', 'OTP_EXPIRED');
  if (row.attempts >= MAX_ATTEMPTS) return new AppError(429, 'OTP_LOCKED', 'Too many incorrect attempts. Please request a new OTP.');
  if (safeEqual(row.code_hash, hashCode(row.purpose, row.email, code))) return null;
  await query('UPDATE email_otps SET attempts = attempts + 1 WHERE id = ?', [row.id], db);
  const left = MAX_ATTEMPTS - row.attempts - 1;
  return badRequest(left ? `Incorrect OTP. You have ${left} ${left === 1 ? 'attempt' : 'attempts'} left.` : 'Incorrect OTP. Please request a new OTP.', 'OTP_INCORRECT');
}

/** Checks a code and swaps it for a single-use token that allows the final step. */
export async function verifyOtp(purpose, email, code) {
  const result = await transaction(async (db) => {
    const row = await find(purpose, email, db);
    const error = await codeError(row, code, db);
    if (error) return { error };
    const token = randomToken(32);
    await query('UPDATE email_otps SET code_hash = NULL, verified_at = ?, token_hash = ?, token_expires_at = ? WHERE id = ?',
      [new Date(), sha256(token), new Date(Date.now() + TOKEN_MINUTES * MINUTE), row.id], db);
    return { token };
  });
  if (result.error) throw result.error;
  return result.token;
}

/** The email of a login that is still waiting for its code. */
export async function loginEmail(purpose, token) {
  const row = await transaction((db) => findLogin(purpose, token, db));
  if (!row) throw loginExpired();
  return row.email;
}

/** Checks the code of a login, uses it up and runs `finish` in the same transaction, so a code opens one session at most. */
export async function finishLogin(purpose, token, code, finish) {
  const result = await transaction(async (db) => {
    const row = await findLogin(purpose, token, db);
    const error = row ? await codeError(row, code, db) : loginExpired();
    if (error) return { error };
    // Completed logins do not count towards the hourly limit. Someone who only knows the password never gets here.
    await query('UPDATE email_otps SET code_hash = NULL, token_hash = NULL, verified_at = ?, used_at = ?, send_count = 0 WHERE id = ?', [new Date(), new Date(), row.id], db);
    return { value: await finish(row.email, db) };
  });
  if (result.error) throw result.error;
  return result.value;
}

/** Uses up the token inside the caller's transaction and returns the email it proves. If that transaction fails, the token stays valid. */
export async function consumeOtpToken(purpose, token, db) {
  const row = await one('SELECT id, email FROM email_otps WHERE token_hash = ? AND purpose = ? AND used_at IS NULL AND token_expires_at > ? FOR UPDATE', [sha256(token), purpose, new Date()], db);
  if (!row) throw badRequest('Your email verification has expired. Please request a new OTP.', 'VERIFICATION_EXPIRED');
  await query('UPDATE email_otps SET used_at = ?, token_hash = NULL WHERE id = ?', [new Date(), row.id], db);
  return row.email;
}

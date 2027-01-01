import { one, query, transaction } from '../config/db.js';
import { badRequest, unavailable } from '../utils/errors.js';
import { log } from '../utils/logger.js';
import { hashPassword } from './accountService.js';
import { record } from './activityService.js';
import { mailAvailable } from './mailService.js';
import { sendAdminPasswordResetOtpEmail } from './otpEmails.js';
import { consumeOtpToken, issueOtp, verifyOtp } from './otpService.js';
import { deleteAllSessions } from './sessionService.js';

const PURPOSE = 'admin_password_reset';

/** Unknown and inactive addresses get a code too, but no email, so the reply never reveals who is staff. */
export async function sendAdminResetOtp(email) {
  if (!mailAvailable()) throw unavailable('Email is not available right now. Please try again later.', 'EMAIL_FAILED');
  const code = await issueOtp(PURPOSE, email);
  const admin = await one("SELECT id, email FROM admin_users WHERE email = ? AND status = 'active'", [email]);
  if (admin) sendAdminPasswordResetOtpEmail(admin.email, code).catch((error) => log.error('admin password reset OTP email failed', { admin: admin.id, error }));
}

export const verifyAdminResetOtp = (email, code) => verifyOtp(PURPOSE, email, code);

/** Sets the password, lifts a lockout and ends every session of this admin. */
export async function resetAdminPassword(token, password, ip) {
  const hash = await hashPassword(password);
  await transaction(async (db) => {
    const email = await consumeOtpToken(PURPOSE, token, db);
    const admin = await one("SELECT id FROM admin_users WHERE email = ? AND status = 'active' FOR UPDATE", [email], db);
    if (!admin) throw badRequest('Your email verification has expired. Please request a new OTP.', 'VERIFICATION_EXPIRED');
    await query('UPDATE admin_users SET password_hash = ?, failed_logins = 0, locked_until = NULL WHERE id = ?', [hash, admin.id], db);
    await deleteAllSessions('admin', admin.id, {}, db);
    await record({ actorType: 'admin', actorId: admin.id, action: 'admin.password_reset', entityType: 'admin', entityId: admin.id, ip }, db);
  });
}

import { env, isProd } from '../config/env.js';
import { one, query } from '../config/db.js';
import { randomToken, sha256 } from '../utils/crypto.js';

const TABLE = { user: 'users', admin: 'admin_users' };
const lifetimeMs = { user: env.SESSION_DAYS * 86_400_000, admin: env.ADMIN_SESSION_HOURS * 3_600_000 };

export const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: isProd, path: '/' };

export async function createSession(type, id, req, db) {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + lifetimeMs[type]);
  await query(
    'INSERT INTO auth_sessions (principal_type, principal_id, token_hash, ip, user_agent, expires_at) VALUES (?,?,?,?,?,?)',
    [type, id, sha256(token), req.ip, (req.get('user-agent') ?? '').slice(0, 255), expiresAt],
    db,
  );
  return { token, cookie: { ...cookieOptions, maxAge: lifetimeMs[type] } };
}

/** Returns the live session with its account, or null. Suspended accounts lose access at once. */
export async function findSession(type, token) {
  if (typeof token !== 'string' || token.length < 40) return null;
  const session = await one(
    'SELECT id, principal_id FROM auth_sessions WHERE token_hash = ? AND principal_type = ? AND expires_at > UTC_TIMESTAMP()',
    [sha256(token), type],
  );
  if (!session) return null;
  const principal = await one(`SELECT * FROM ${TABLE[type]} WHERE id = ? AND status = 'active'`, [session.principal_id]);
  if (!principal) return null;
  delete principal.password_hash;
  return { id: session.id, principal };
}

export const deleteSession = (id) => query('DELETE FROM auth_sessions WHERE id = ?', [id]);

/** Ends every session, and any owner login that still waits for its OTP. */
export async function deleteAllSessions(type, id, { except = 0 } = {}, db) {
  await query('DELETE FROM auth_sessions WHERE principal_type = ? AND principal_id = ? AND id <> ?', [type, id, except], db);
  if (type === 'user') await query("UPDATE email_otps SET code_hash = NULL, token_hash = NULL WHERE purpose = 'login' AND email = (SELECT email FROM users WHERE id = ?)", [id], db);
}

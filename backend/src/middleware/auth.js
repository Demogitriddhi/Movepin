import { allowedOrigins, isProd } from '../config/env.js';
import { ROLE_PERMISSIONS } from '../config/constants.js';
import { findSession } from '../services/sessionService.js';
import { forbidden, unauthorized } from '../utils/errors.js';

export const COOKIE = isProd ? { user: '__Host-pn_user', admin: '__Host-pn_admin' } : { user: 'pn_user', admin: 'pn_admin' };
/** Set after an owner's correct password. It only allows entering the emailed OTP, and never opens a protected route. */
export const LOGIN_COOKIE = `${COOKIE.user}_login`;

export async function requireUser(req, _res, next) {
  const session = await findSession('user', req.cookies?.[COOKIE.user]);
  if (!session) throw unauthorized();
  req.user = session.principal;
  req.sessionId = session.id;
  next();
}

export async function requireAdmin(req, _res, next) {
  const session = await findSession('admin', req.cookies?.[COOKIE.admin]);
  if (!session) throw unauthorized();
  req.admin = session.principal;
  req.sessionId = session.id;
  next();
}

export const permissionsOf = (role) => ROLE_PERMISSIONS[role] ?? [];
export const can = (admin, permission) => {
  const granted = permissionsOf(admin.role);
  return granted.includes('*') || granted.includes(permission);
};
export const permit = (permission) => (req, _res, next) => {
  if (!can(req.admin, permission)) throw forbidden();
  next();
};

/** CSRF defence: a cross-site page can neither send this header nor pass the origin check. */
export function csrfGuard(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const { origin } = req.headers;
  if (origin && !allowedOrigins.has(origin)) throw forbidden('This request came from an unexpected origin.', 'BAD_ORIGIN');
  if (req.get('X-Requested-With') !== 'Movepin') throw forbidden('Missing request header.', 'CSRF');
  return next();
}

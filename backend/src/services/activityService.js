import { query } from '../config/db.js';

/** Appends to the audit trail. Never pass secrets, tokens or full addresses in metadata. */
export function record({ actorType, actorId = null, action, entityType = null, entityId = null, metadata = null, ip = null }, db) {
  return query(
    'INSERT INTO activity_logs (actor_type, actor_id, action, entity_type, entity_id, metadata, ip) VALUES (?,?,?,?,?,?,?)',
    [actorType, actorId, action, entityType, entityId, metadata && JSON.stringify(metadata), ip],
    db,
  );
}
export const byUser = (req) => ({ actorType: 'user', actorId: req.user.id, ip: req.ip });
export const byAdmin = (req) => ({ actorType: 'admin', actorId: req.admin.id, ip: req.ip });
export const SYSTEM = { actorType: 'system' };

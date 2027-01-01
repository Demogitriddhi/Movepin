import { env, integrations } from '../config/env.js';
import { one, query, transaction } from '../config/db.js';
import * as qrModel from '../models/qrModel.js';
import { hashIp, hmacHex, randomToken, safeEqual, sha256 } from '../utils/crypto.js';
import { isLive } from './qrService.js';
import { AppError, badRequest, conflict, notFound, tooMany } from '../utils/errors.js';
import { record } from './activityService.js';
import { connectMaskedCall } from './messagingService.js';
import { deliverQueued, notify } from './notificationService.js';
import { getSettings } from './settingsService.js';
import { log } from '../utils/logger.js';

const unavailableQr = () => new AppError(410, 'QR_UNAVAILABLE', 'This QR code is not active right now.');

const subscriptionInactive = () => new AppError(403, 'SUBSCRIPTION_INACTIVE',
  "This vehicle owner's subscription is inactive or expired. Please ask the vehicle owner to activate their subscription to access contact details.");

const hasLiveSubscription = (r) => isLive({ status: r.subscription_status, expires_at: r.expires_at });

/** Every public QR route calls this before using the row. The error carries no vehicle or owner details. */
function refusal(r) {
  if (r.deleted_at) return unavailableQr();
  if (!hasLiveSubscription(r)) return subscriptionInactive();
  return r.qr_status === 'active' && r.vehicle_status === 'active' && r.user_status === 'active' ? null : unavailableQr();
}
async function loadAvailable(token) {
  const row = await load(token);
  const refused = refusal(row);
  if (refused) throw refused;
  return row;
}

function publicName(r) {
  if (r.name_visibility === 'hidden') return null;
  const name = r.display_name || r.full_name;
  return r.name_visibility === 'first' ? name.split(' ')[0] : name;
}

const device = (ua = '') => (/iphone|ipad/i.test(ua) ? 'iPhone / iPad' : /android/i.test(ua) ? 'Android' : /mobile/i.test(ua) ? 'Phone' : 'Computer');

// A signed timestamp issued with the page. Scripts posting blindly have none, or answer too fast.
const formToken = (qrId, at = Date.now()) => `${at}.${hmacHex(env.HASH_SECRET, `form:${qrId}:${at}`)}`;
function checkForm(qrId, value) {
  const [at, signature] = String(value).split('.');
  const age = Date.now() - Number(at);
  if (!signature || !safeEqual(signature, hmacHex(env.HASH_SECRET, `form:${qrId}:${at}`)) || age > 7_200_000) {
    throw badRequest('This page has expired. Scan the QR code again.', 'FORM_EXPIRED');
  }
  if (age < 1500) throw tooMany('Please wait a moment and try again.');
}

async function load(token) {
  const row = await qrModel.findForScan(sha256(token));
  if (!row) throw notFound('QR code');
  return row;
}

export async function viewScan(token, req) {
  const row = await load(token);
  const refused = refusal(row);
  const shown = !refused;
  const ipHash = hashIp(req.ip);
  const recent = await one('SELECT id FROM scan_logs WHERE qr_code_id = ? AND ip_hash = ? AND created_at > UTC_TIMESTAMP() - INTERVAL 10 MINUTE LIMIT 1', [row.qr_id, ipHash]);
  if (!recent) {
    await query('INSERT INTO scan_logs (qr_code_id, user_id, vehicle_id, result, ip_hash, device) VALUES (?,?,?,?,?,?)', [row.qr_id, row.user_id, row.vehicle_id, shown ? 'shown' : 'unavailable', ipHash, device(req.get('user-agent'))]);
    await query('UPDATE qr_codes SET scan_count = scan_count + 1, last_scanned_at = UTC_TIMESTAMP() WHERE id = ?', [row.qr_id]);
    if (shown && (await getSettings())['notifications.scan_alerts']) {
      await notify(undefined, { id: row.user_id }, { type: 'scan', title: `${row.registration_number} was scanned`, body: 'Someone opened the page for this vehicle.', link: '/dashboard/scans', channels: ['in_app'] });
    }
  }
  if (refused) throw refused;
  return {
    reference: row.reference,
    vehicle: { registration_number: row.registration_number, type: row.vehicle_type, brand: row.brand, model: row.model, colour: row.colour },
    owner_name: publicName(row),
    call: row.call_mode === 'off' ? 'off' : row.call_mode === 'direct' ? 'direct' : integrations.maskedCalls ? 'masked' : 'callback',
    form_token: formToken(row.qr_id),
  };
}

async function guard(row, ipHash) {
  const settings = await getSettings();
  const blocked = await one('SELECT id FROM scan_blocks WHERE user_id = ? AND ip_hash = ? AND expires_at > UTC_TIMESTAMP()', [row.user_id, ipHash]);
  if (blocked) throw tooMany('You cannot send more messages to this owner right now.');
  const { mine, all_recent: total } = await one(
    `SELECT COALESCE(SUM(ip_hash = ? AND created_at > UTC_TIMESTAMP() - INTERVAL 10 MINUTE), 0) AS mine, COUNT(*) AS all_recent
       FROM contact_requests WHERE qr_code_id = ? AND created_at > UTC_TIMESTAMP() - INTERVAL 1 HOUR`, [ipHash, row.qr_id]);
  if (Number(mine) >= settings['contact.max_per_sender_10min']) throw tooMany('You have already sent several messages. Please give the owner a few minutes to reply.');
  if (total >= settings['contact.max_per_qr_hour']) throw tooMany('This owner has received many messages in the last hour. Please try again later.');
}

const LINK = /(https?:|www\.|\b[\w-]+\.(?:com|in|net|org|io|xyz|info|link|ly|me)\b)/i;

/** Saves the request and alerts the owner. Returns a private status link for the sender. */
export async function createRequest(token, input, req) {
  const row = await loadAvailable(token);
  if (input.website) return { status_token: randomToken(24), status: 'pending' }; // honeypot: look successful, do nothing
  checkForm(row.qr_id, input.form_token);
  if (LINK.test(input.message)) throw badRequest('Links are not allowed in messages.', 'LINKS_NOT_ALLOWED');
  const ipHash = hashIp(req.ip);
  await guard(row, ipHash);

  const statusToken = randomToken(24);
  await transaction(async (db) => {
    const { insertId } = await query(
      'INSERT INTO contact_requests (user_id, vehicle_id, qr_code_id, request_type, message, scanner_name, scanner_phone, ip_hash, status_token_hash) VALUES (?,?,?,?,?,?,?,?,?)',
      [row.user_id, row.vehicle_id, row.qr_id, input.request_type, input.message, input.name, input.phone, ipHash, sha256(statusToken)], db);
    const from = [input.name, input.phone && `+91 ${input.phone}`].filter(Boolean).join(', ');
    await notify(db, { ...row, id: row.user_id }, {
      type: 'contact_request',
      requestId: insertId,
      title: { move_vehicle: `Please move ${row.registration_number}`, message: `New message about ${row.registration_number}`, callback: `Call back about ${row.registration_number}` }[input.request_type],
      body: `${input.message}${from ? `\nFrom: ${from}` : ''}`,
      link: `/dashboard/requests?open=${insertId}`,
      channels: ['in_app', 'whatsapp', 'sms', 'email'],
    });
    await record({ actorType: 'public', action: 'request.created', entityType: 'contact_request', entityId: insertId, metadata: { type: input.request_type } }, db);
  });
  deliverQueued();
  return { status_token: statusToken, status: 'pending' };
}

/** "Call owner". The owner's number is only ever returned if the owner chose direct calls. */
export async function callOwner(token, input, req) {
  const row = await loadAvailable(token);
  if (row.call_mode === 'off') throw conflict('This owner prefers messages.', 'CALLS_OFF');
  if (row.call_mode === 'direct') {
    checkForm(row.qr_id, input.form_token);
    await guard(row, hashIp(req.ip));
    await record({ actorType: 'public', action: 'call.number_shown', entityType: 'vehicle', entityId: row.vehicle_id });
    return { mode: 'direct', tel: `+91${row.mobile}` };
  }
  if (!input.phone) throw new AppError(422, 'VALIDATION_FAILED', 'Enter your mobile number so the owner can reach you.', { fields: { phone: 'Enter your mobile number' } });
  const request = await createRequest(token, { ...input, request_type: 'callback', message: input.message || 'Please call me about your vehicle.' }, req);
  if (integrations.maskedCalls && !input.website) {
    try {
      await connectMaskedCall(input.phone, row.mobile);
      return { mode: 'masked', ...request };
    } catch (error) {
      log.warn('masked call failed; callback request kept', { reason: error.message });
    }
  }
  return { mode: 'callback', ...request };
}

export async function requestStatus(token) {
  const row = await one(
    `SELECT r.status, r.request_type, r.message, r.owner_reply, r.created_at, r.notified_at, r.acknowledged_at, r.resolved_at, v.registration_number,
            s.status AS subscription_status, s.expires_at
       FROM contact_requests r JOIN vehicles v ON v.id = r.vehicle_id LEFT JOIN subscriptions s ON s.vehicle_id = r.vehicle_id
      WHERE r.status_token_hash = ?`, [sha256(token)]);
  if (!row) throw notFound('Request');
  if (!hasLiveSubscription(row)) throw subscriptionInactive();
  const { subscription_status: _status, expires_at: _expiry, ...request } = row;
  return request;
}

export async function cancelRequest(token) {
  await requestStatus(token);
  const result = await query("UPDATE contact_requests SET status = 'cancelled', cancelled_at = UTC_TIMESTAMP() WHERE status_token_hash = ? AND status IN ('pending','notified','acknowledged')", [sha256(token)]);
  if (!result.affectedRows) throw conflict('This request is already closed.');
  return requestStatus(token);
}

/** Owner (or admin, with userId null) moves a request forward. Closed requests stay closed. */
export async function updateRequest(id, { status, owner_reply: reply }, { userId = null, actor }) {
  return transaction(async (db) => {
    const row = await one('SELECT * FROM contact_requests WHERE id = ? FOR UPDATE', [id], db);
    if (!row || (userId && row.user_id !== userId)) throw notFound('Request');
    if (['resolved', 'cancelled'].includes(row.status)) throw conflict('This request is already closed.');
    if (userId && reply) {
      const subscription = await one('SELECT status, expires_at FROM subscriptions WHERE vehicle_id = ?', [row.vehicle_id], db);
      if (!isLive(subscription)) throw conflict('Renew the subscription to reply to people who scan your code.', 'SUBSCRIPTION_REQUIRED');
    }
    await query(
      `UPDATE contact_requests SET status = ?, owner_reply = COALESCE(?, owner_reply),
        acknowledged_at = COALESCE(acknowledged_at, UTC_TIMESTAMP()), resolved_at = IF(? = 'resolved', UTC_TIMESTAMP(), resolved_at) WHERE id = ?`,
      [status, reply ?? null, status, id], db);
    await record({ ...actor, action: `request.${status}`, entityType: 'contact_request', entityId: id }, db);
    return one('SELECT * FROM contact_requests WHERE id = ?', [id], db);
  });
}

export async function blockSender(requestId, userId, actor) {
  const row = await one('SELECT ip_hash FROM contact_requests WHERE id = ? AND user_id = ?', [requestId, userId]);
  if (!row) throw notFound('Request');
  if (!row.ip_hash) throw conflict('Sender details for this request have already been erased.');
  // Time-limited, because many phones can share one mobile-network address.
  await query('INSERT INTO scan_blocks (user_id, ip_hash, expires_at) VALUES (?,?, UTC_TIMESTAMP() + INTERVAL 7 DAY) ON DUPLICATE KEY UPDATE expires_at = VALUES(expires_at)', [userId, row.ip_hash]);
  await record({ ...actor, action: 'request.sender_blocked', entityType: 'contact_request', entityId: requestId });
}

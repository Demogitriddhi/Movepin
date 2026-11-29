// Queries used to read and write the `qr_codes` table.
// The CREATE TABLE query lives in config/database.js.

export const INSERT_QR_CODE = `
  INSERT INTO qr_codes (token, created_by) VALUES (?, ?)
`;

// QR codes the user generated or has linked to one of their vehicles
export const FIND_QR_CODES_FOR_USER = `
  SELECT q.id, q.token, q.vehicle_id, q.assigned_at, q.created_at,
         v.registration_no, v.type, v.type_other, v.owner_name, v.city, v.status AS vehicle_status
  FROM qr_codes q
  LEFT JOIN vehicles v ON v.id = q.vehicle_id
  WHERE q.created_by = ? OR v.user_id = ?
  ORDER BY q.id DESC
`;

export const FIND_QR_CODE_BY_TOKEN = `
  SELECT id, token, vehicle_id FROM qr_codes WHERE token = ?
`;

// Only succeeds while the QR is still free, so two people can never claim the same sticker
export const ASSIGN_QR_CODE = `
  UPDATE qr_codes SET vehicle_id = ?, assigned_at = NOW() WHERE token = ? AND vehicle_id IS NULL
`;

// Public scan page: only what a stranger needs to see
export const FIND_PUBLIC_VEHICLE_BY_TOKEN = `
  SELECT v.id, v.type, v.type_other, v.registration_no, v.owner_name, v.city, v.direct_call_opt_in, v.status
  FROM qr_codes q
  JOIN vehicles v ON v.id = q.vehicle_id
  WHERE q.token = ?
`;

export const FIND_CONTACTS_FOR_VEHICLE = `
  SELECT phone, relation FROM vehicle_contacts WHERE vehicle_id = ? ORDER BY sort_order
`;

// A QR created already linked to a vehicle (public Register Vehicle form)
export const INSERT_ASSIGNED_QR_CODE = `
  INSERT INTO qr_codes (token, vehicle_id, assigned_at) VALUES (?, ?, NOW())
`;

// What the PIN check needs: the vehicle behind a QR and its PIN hash
export const FIND_EDIT_INFO_BY_TOKEN = `
  SELECT q.id AS qr_id, v.id AS vehicle_id, v.edit_pin_hash
  FROM qr_codes q
  JOIN vehicles v ON v.id = q.vehicle_id
  WHERE q.token = ?
`;

export const SET_VEHICLE_EDIT_PIN = `
  UPDATE vehicles SET edit_pin_hash = ? WHERE id = ?
`;

export const DELETE_FREE_QR_CODE_FOR_USER = `
  DELETE FROM qr_codes WHERE id = ? AND created_by = ? AND vehicle_id IS NULL
`;

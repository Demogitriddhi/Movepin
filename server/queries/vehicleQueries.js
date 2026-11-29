// Queries used to read and write the `vehicles` and `vehicle_contacts` tables.
// The CREATE TABLE queries live in config/database.js.

const FIELDS =
  "id, user_id, type, type_other, registration_no, registration_name, owner_name, city, direct_call_opt_in, status, created_at, updated_at";

export const INSERT_VEHICLE = `
  INSERT INTO vehicles (user_id, type, type_other, registration_no, registration_name, owner_name, city, direct_call_opt_in)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`;

export const FIND_VEHICLE_BY_ID = `
  SELECT ${FIELDS} FROM vehicles WHERE id = ?
`;

// Every query below filters by user_id so owners only ever touch their own vehicles
export const FIND_VEHICLE_BY_ID_FOR_USER = `
  SELECT ${FIELDS} FROM vehicles WHERE id = ? AND user_id = ?
`;

export const FIND_VEHICLES_BY_USER = `
  SELECT ${FIELDS} FROM vehicles WHERE user_id = ? ORDER BY status = 'active' DESC, created_at DESC
`;

// ---------- Admin: every vehicle, including ones from the public form (user_id NULL) ----------
// The "ForUser" queries above become these when the logged-in user is an admin

export const FIND_ALL_VEHICLES_WITH_ACCOUNT = `
  SELECT v.id, v.user_id, v.type, v.type_other, v.registration_no, v.registration_name, v.owner_name, v.city,
         v.direct_call_opt_in, v.status, v.created_at, v.updated_at,
         u.name AS account_name, u.email AS account_email
  FROM vehicles v
  LEFT JOIN users u ON u.id = v.user_id
  ORDER BY v.status = 'active' DESC, v.created_at DESC
`;

export const UPDATE_VEHICLE_ADMIN = `
  UPDATE vehicles
  SET type = ?, type_other = ?, registration_no = ?, registration_name = ?, owner_name = ?, city = ?, direct_call_opt_in = ?, status = ?
  WHERE id = ?
`;

export const SET_VEHICLE_STATUS_ADMIN = `
  UPDATE vehicles SET status = ? WHERE id = ?
`;

export const DELETE_VEHICLE_ADMIN = `
  DELETE FROM vehicles WHERE id = ?
`;

export const FIND_VEHICLE_BY_REGISTRATION_NO = `
  SELECT id, user_id, status FROM vehicles WHERE registration_no = ?
`;

export const UPDATE_VEHICLE_FOR_USER = `
  UPDATE vehicles
  SET type = ?, type_other = ?, registration_no = ?, registration_name = ?, owner_name = ?, city = ?, direct_call_opt_in = ?, status = ?
  WHERE id = ? AND user_id = ?
`;

export const SET_VEHICLE_STATUS_FOR_USER = `
  UPDATE vehicles SET status = ? WHERE id = ? AND user_id = ?
`;

// Permanent; its phone numbers are removed too (ON DELETE CASCADE)
export const DELETE_VEHICLE_FOR_USER = `
  DELETE FROM vehicles WHERE id = ? AND user_id = ?
`;

// ---------- Contacts ----------

// Rows are added with one VALUES (?, ?, ?, ?) group per contact
export const INSERT_CONTACTS = `
  INSERT INTO vehicle_contacts (vehicle_id, phone, relation, sort_order) VALUES
`;

export const DELETE_CONTACTS_BY_VEHICLE = `
  DELETE FROM vehicle_contacts WHERE vehicle_id = ?
`;

// `?` is expanded to the list of vehicle ids by mysql2's query()
export const FIND_CONTACTS_BY_VEHICLES = `
  SELECT vehicle_id, phone, relation FROM vehicle_contacts WHERE vehicle_id IN (?) ORDER BY vehicle_id, sort_order
`;

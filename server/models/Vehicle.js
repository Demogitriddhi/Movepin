import pool from "../config/database.js";
import {
  INSERT_VEHICLE,
  FIND_VEHICLE_BY_ID,
  FIND_VEHICLE_BY_ID_FOR_USER,
  FIND_VEHICLES_BY_USER,
  FIND_VEHICLE_BY_REGISTRATION_NO,
  UPDATE_VEHICLE_FOR_USER,
  SET_VEHICLE_STATUS_FOR_USER,
  DELETE_VEHICLE_FOR_USER,
  INSERT_CONTACTS,
  DELETE_CONTACTS_BY_VEHICLE,
  FIND_CONTACTS_BY_VEHICLES,
  FIND_ALL_VEHICLES_WITH_ACCOUNT,
  UPDATE_VEHICLE_ADMIN,
  SET_VEHICLE_STATUS_ADMIN,
  DELETE_VEHICLE_ADMIN,
} from "../queries/vehicleQueries.js";

// In the "...ForUser" methods, userId = null means "admin": no owner filter

// "gj 01-ab 1234" -> "GJ01AB1234"
export const normalizeRegistrationNo = (value) => String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

const clean = (value) => String(value || "").trim().replace(/\s+/g, " ");

// Attach each vehicle's contacts as `contacts: [{ phone, relation }]`
const withContacts = async (vehicles) => {
  if (!vehicles.length) return vehicles;
  const [rows] = await pool.query(FIND_CONTACTS_BY_VEHICLES, [vehicles.map((v) => v.id)]);
  return vehicles.map((v) => ({
    ...v,
    contacts: rows.filter((r) => r.vehicle_id === v.id).map(({ phone, relation }) => ({ phone, relation })),
  }));
};

const saveContacts = async (connection, vehicleId, contacts) => {
  await connection.execute(DELETE_CONTACTS_BY_VEHICLE, [vehicleId]);
  if (!contacts.length) return;
  const placeholders = contacts.map(() => "(?, ?, ?, ?)").join(", ");
  const values = contacts.flatMap((c, i) => [vehicleId, c.phone, c.relation, i]);
  await connection.execute(INSERT_CONTACTS + placeholders, values);
};

// Runs `work(connection)` so the vehicle and its contacts are saved together or not at all
const inTransaction = async (work) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

const vehicleValues = (data) => [
  data.type,
  data.type === "other" ? clean(data.type_other) : null,
  normalizeRegistrationNo(data.registration_no),
  clean(data.registration_name),
  clean(data.owner_name),
  clean(data.city),
  data.direct_call_opt_in ? 1 : 0,
];

const Vehicle = {
  // `data.contacts` must already be validated: [{ phone, relation }]
  // `onCreated(connection, vehicleId)` runs in the same transaction (used to link a QR code);
  // if it throws, the vehicle is not saved
  async create(userId, data, onCreated) {
    const id = await inTransaction(async (connection) => {
      const [result] = await connection.execute(INSERT_VEHICLE, [userId, ...vehicleValues(data)]);
      await saveContacts(connection, result.insertId, data.contacts);
      if (onCreated) await onCreated(connection, result.insertId);
      return result.insertId;
    });
    return Vehicle.findById(id);
  },

  async findById(id) {
    const [rows] = await pool.execute(FIND_VEHICLE_BY_ID, [id]);
    return (await withContacts(rows))[0] || null;
  },

  async findByIdForUser(id, userId) {
    if (userId === null) return Vehicle.findById(id);
    const [rows] = await pool.execute(FIND_VEHICLE_BY_ID_FOR_USER, [id, userId]);
    return (await withContacts(rows))[0] || null;
  },

  // Admin list: every vehicle, with the account that added it (account_name NULL = public form)
  async findAllWithAccount() {
    const [rows] = await pool.execute(FIND_ALL_VEHICLES_WITH_ACCOUNT);
    return withContacts(rows);
  },

  async findAllByUser(userId) {
    const [rows] = await pool.execute(FIND_VEHICLES_BY_USER, [userId]);
    return withContacts(rows);
  },

  async findByRegistrationNo(registrationNo) {
    const [rows] = await pool.execute(FIND_VEHICLE_BY_REGISTRATION_NO, [normalizeRegistrationNo(registrationNo)]);
    return rows[0] || null;
  },

  // `data` is the full new state of the vehicle, including its full contacts list
  async updateForUser(id, userId, data) {
    await inTransaction(async (connection) => {
      if (userId === null) await connection.execute(UPDATE_VEHICLE_ADMIN, [...vehicleValues(data), data.status, id]);
      else await connection.execute(UPDATE_VEHICLE_FOR_USER, [...vehicleValues(data), data.status, id, userId]);
      await saveContacts(connection, id, data.contacts);
    });
    return Vehicle.findByIdForUser(id, userId);
  },

  // status: "active" | "inactive"; returns the updated vehicle, or null if not found
  async setStatusForUser(id, userId, status) {
    const [result] = userId === null
      ? await pool.execute(SET_VEHICLE_STATUS_ADMIN, [status, id])
      : await pool.execute(SET_VEHICLE_STATUS_FOR_USER, [status, id, userId]);
    return result.affectedRows > 0 ? Vehicle.findByIdForUser(id, userId) : null;
  },

  async deleteForUser(id, userId) {
    const [result] = userId === null
      ? await pool.execute(DELETE_VEHICLE_ADMIN, [id])
      : await pool.execute(DELETE_VEHICLE_FOR_USER, [id, userId]);
    return result.affectedRows > 0;
  },
};

export default Vehicle;

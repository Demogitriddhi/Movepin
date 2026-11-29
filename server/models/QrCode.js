import crypto from "crypto";
import pool from "../config/database.js";
import {
  INSERT_QR_CODE,
  FIND_QR_CODES_FOR_USER,
  FIND_QR_CODE_BY_TOKEN,
  ASSIGN_QR_CODE,
  FIND_PUBLIC_VEHICLE_BY_TOKEN,
  FIND_CONTACTS_FOR_VEHICLE,
  DELETE_FREE_QR_CODE_FOR_USER,
  INSERT_ASSIGNED_QR_CODE,
  FIND_EDIT_INFO_BY_TOKEN,
  SET_VEHICLE_EDIT_PIN,
} from "../queries/qrQueries.js";

// 16 random bytes -> 22 URL-safe characters; impossible to guess
const newToken = () => crypto.randomBytes(16).toString("base64url");

// Printed under the QR so people can tell stickers apart: MP000001
export const qrLabel = (id) => `MP${String(id).padStart(6, "0")}`;

export class QrAlreadyUsedError extends Error {}

// "GJ01AB1234" -> "GJ 01 •• 1234": enough to recognise the vehicle, not to look it up
const maskRegistrationNo = (regNo) => {
  const match = regNo.match(/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{4})$/);
  if (match) return [match[1], match[2], match[3] ? "••" : "", match[4]].filter(Boolean).join(" ");
  return `${regNo.slice(0, 2)} •• ${regNo.slice(-4)}`;
};

const QrCode = {
  async createMany(userId, quantity) {
    const ids = [];
    for (let i = 0; i < quantity; i++) {
      const [result] = await pool.execute(INSERT_QR_CODE, [newToken(), userId]);
      ids.push(result.insertId);
    }
    return ids;
  },

  async findAllForUser(userId) {
    const [rows] = await pool.execute(FIND_QR_CODES_FOR_USER, [userId, userId]);
    return rows.map((r) => ({ ...r, label: qrLabel(r.id) }));
  },

  async findByToken(token) {
    const [rows] = await pool.execute(FIND_QR_CODE_BY_TOKEN, [String(token)]);
    return rows[0] ? { ...rows[0], label: qrLabel(rows[0].id) } : null;
  },

  // Call inside the vehicle's transaction; throws if someone else claimed the QR first
  async assign(connection, token, vehicleId) {
    const [result] = await connection.execute(ASSIGN_QR_CODE, [vehicleId, String(token)]);
    if (result.affectedRows === 0) throw new QrAlreadyUsedError("This QR code is already linked to a vehicle");
  },

  // Safe for anyone who scans the QR: no phone numbers unless the owner allowed direct calls
  async findPublicVehicle(token) {
    const [rows] = await pool.execute(FIND_PUBLIC_VEHICLE_BY_TOKEN, [String(token)]);
    const v = rows[0];
    if (!v) return null;
    const vehicle = {
      type: v.type,
      type_other: v.type_other,
      registration_no: maskRegistrationNo(v.registration_no),
      owner_name: v.owner_name,
      city: v.city,
      active: v.status === "active",
      direct_call: Boolean(v.direct_call_opt_in) && v.status === "active",
      contacts: [],
    };
    if (vehicle.direct_call) {
      const [contacts] = await pool.execute(FIND_CONTACTS_FOR_VEHICLE, [v.id]);
      vehicle.contacts = contacts;
    }
    return vehicle;
  },

  // Inside the vehicle's transaction: make a new QR already linked to it. Returns { token, label }
  async createForVehicle(connection, vehicleId) {
    const token = newToken();
    const [result] = await connection.execute(INSERT_ASSIGNED_QR_CODE, [token, vehicleId]);
    return { token, label: qrLabel(result.insertId) };
  },

  async findEditInfo(token) {
    const [rows] = await pool.execute(FIND_EDIT_INFO_BY_TOKEN, [String(token)]);
    return rows[0] || null;
  },

  // Inside the vehicle's transaction: store the hashed PIN
  async setEditPin(connection, vehicleId, pinHash) {
    await connection.execute(SET_VEHICLE_EDIT_PIN, [pinHash, vehicleId]);
  },

  async deleteFree(id, userId) {
    const [result] = await pool.execute(DELETE_FREE_QR_CODE_FOR_USER, [id, userId]);
    return result.affectedRows > 0;
  },
};

export default QrCode;

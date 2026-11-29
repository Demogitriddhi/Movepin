import bcrypt from "bcryptjs";
import pool from "../config/database.js";
import {
  INSERT_USER,
  FIND_USER_BY_ID,
  FIND_USER_BY_EMAIL_WITH_PASSWORD,
  FIND_USER_BY_EMAIL_OR_PHONE,
  UPDATE_LAST_LOGIN,
} from "../queries/userQueries.js";

const SALT_ROUNDS = 10;

const normalizeEmail = (email) => email.trim().toLowerCase();

const User = {
  // Create a user; the password is hashed before it is stored
  async create({ name, email, phone, password }) {
    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);
    const [result] = await pool.execute(INSERT_USER, [name.trim(), normalizeEmail(email), phone.trim(), hashedPassword]);
    return User.findById(result.insertId);
  },

  async findById(id) {
    const [rows] = await pool.execute(FIND_USER_BY_ID, [id]);
    return rows[0] || null;
  },

  // Includes the password hash: only use this for login checks
  async findByEmailWithPassword(email) {
    const [rows] = await pool.execute(FIND_USER_BY_EMAIL_WITH_PASSWORD, [normalizeEmail(email)]);
    return rows[0] || null;
  },

  async existsByEmailOrPhone(email, phone) {
    const [rows] = await pool.execute(FIND_USER_BY_EMAIL_OR_PHONE, [normalizeEmail(email), phone.trim()]);
    return {
      email: rows.some((r) => r.email === normalizeEmail(email)),
      phone: rows.some((r) => r.phone === phone.trim()),
    };
  },

  comparePassword(plainPassword, hashedPassword) {
    return bcrypt.compare(plainPassword, hashedPassword);
  },

  async updateLastLogin(id) {
    await pool.execute(UPDATE_LAST_LOGIN, [id]);
  },
};

export default User;

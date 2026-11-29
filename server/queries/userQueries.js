// Queries used to read and write the `users` table.
// The CREATE TABLE query lives in config/database.js.

// Columns that are safe to send to the client (no password)
const PUBLIC_FIELDS = "id, name, email, phone, role, is_active, last_login, created_at, updated_at";

export const INSERT_USER = `
  INSERT INTO users (name, email, phone, password, role, is_active, last_login)
  VALUES (?, ?, ?, ?, 'user', 1, NOW())
`;

export const FIND_USER_BY_ID = `
  SELECT ${PUBLIC_FIELDS} FROM users WHERE id = ?
`;

// Includes the password hash: only for the login check
export const FIND_USER_BY_EMAIL_WITH_PASSWORD = `
  SELECT * FROM users WHERE email = ?
`;

export const FIND_USER_BY_EMAIL_OR_PHONE = `
  SELECT email, phone FROM users WHERE email = ? OR phone = ?
`;

export const UPDATE_LAST_LOGIN = `
  UPDATE users SET last_login = NOW() WHERE id = ?
`;

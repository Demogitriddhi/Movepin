import mysql from "mysql2/promise";

// One shared connection pool for the whole app
const pool = mysql.createPool({
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "movepin",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  connectTimeout: 5000,
  dateStrings: true,
});

// ---------- Tables ----------
// Created automatically when the server starts (skipped if they already exist)

// users: everyone who registers on Movepin
const CREATE_USERS_TABLE = `
  CREATE TABLE IF NOT EXISTS users (
    id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name        VARCHAR(50)  NOT NULL,
    email       VARCHAR(100) NOT NULL,
    phone       VARCHAR(10)  NOT NULL,
    password    VARCHAR(255) NOT NULL COMMENT 'bcrypt hash, never plain text',
    role        ENUM('user', 'admin') NOT NULL DEFAULT 'user',
    is_active   TINYINT(1)   NOT NULL DEFAULT 1,
    last_login  DATETIME     NULL DEFAULT NULL,
    created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_email (email),
    UNIQUE KEY uq_users_phone (phone)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
`;

// vehicles: each user can register many vehicles
// Must be created after `users` because of the foreign key
// `type` is checked in the app against VEHICLE_TYPES (constants/vehicle.js) so new types need no migration
const CREATE_VEHICLES_TABLE = `
  CREATE TABLE IF NOT EXISTS vehicles (
    id                 INT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id            INT UNSIGNED NULL DEFAULT NULL COMMENT 'NULL when added from the public form without an account',
    type               VARCHAR(20)  NOT NULL,
    type_other         VARCHAR(50)  NULL DEFAULT NULL COMMENT 'what the vehicle is, only when type = other',
    registration_no    VARCHAR(15)  NOT NULL COMMENT 'normalized: uppercase, no spaces or dashes',
    registration_name  VARCHAR(100) NOT NULL COMMENT 'owner name as written on the RC',
    owner_name         VARCHAR(100) NOT NULL COMMENT 'person to contact about this vehicle',
    city               VARCHAR(60)  NOT NULL,
    direct_call_opt_in TINYINT(1)   NOT NULL DEFAULT 0 COMMENT 'owner allows scanners to call directly',
    status             ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_vehicles_registration_no (registration_no),
    KEY idx_vehicles_user_id (user_id),
    CONSTRAINT fk_vehicles_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
`;

const ADD_VEHICLE_TYPE_OTHER_COLUMN = `
  ALTER TABLE vehicles
  ADD COLUMN IF NOT EXISTS type_other VARCHAR(50) NULL DEFAULT NULL
    COMMENT 'what the vehicle is, only when type = other' AFTER type
`;

// Vehicles from the public "Register Vehicle" form have no account (user_id NULL)
const ALLOW_VEHICLES_WITHOUT_ACCOUNT = `
  ALTER TABLE vehicles MODIFY user_id INT UNSIGNED NULL DEFAULT NULL
    COMMENT 'NULL when added from the public form without an account'
`;

// Vehicles without an account are edited with a 6-digit PIN (stored hashed, like a password)
const ADD_VEHICLE_EDIT_PIN_COLUMN = `
  ALTER TABLE vehicles
  ADD COLUMN IF NOT EXISTS edit_pin_hash VARCHAR(255) NULL DEFAULT NULL
    COMMENT 'bcrypt hash of the edit PIN given when the QR was activated without an account' AFTER status
`;

// vehicle_contacts: the phone numbers (with relation) for a vehicle, 1 to 5 per vehicle
const CREATE_VEHICLE_CONTACTS_TABLE = `
  CREATE TABLE IF NOT EXISTS vehicle_contacts (
    id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
    vehicle_id  INT UNSIGNED NOT NULL,
    phone       VARCHAR(10)  NOT NULL,
    relation    VARCHAR(20)  NOT NULL,
    sort_order  TINYINT UNSIGNED NOT NULL DEFAULT 0,
    created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_vehicle_contacts_vehicle_id (vehicle_id),
    CONSTRAINT fk_vehicle_contacts_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
`;

// qr_codes: printable QR stickers. Scanning one opens /q/<token>
// A free QR (vehicle_id NULL) opens the Add Vehicle form; filling it links the vehicle.
// Deleting the vehicle frees the QR again (ON DELETE SET NULL).
const CREATE_QR_CODES_TABLE = `
  CREATE TABLE IF NOT EXISTS qr_codes (
    id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
    token       VARCHAR(32)  NOT NULL COMMENT 'random, unguessable; the only thing inside the QR URL',
    created_by  INT UNSIGNED NULL DEFAULT NULL,
    vehicle_id  INT UNSIGNED NULL DEFAULT NULL,
    assigned_at DATETIME     NULL DEFAULT NULL,
    created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_qr_codes_token (token),
    UNIQUE KEY uq_qr_codes_vehicle_id (vehicle_id),
    KEY idx_qr_codes_created_by (created_by),
    CONSTRAINT fk_qr_codes_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_qr_codes_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
`;

// Check the database is reachable and make sure the tables exist
export const connectDB = async () => {
  try {
    const connection = await pool.getConnection();
    console.log(`MySQL connected: ${process.env.DB_HOST}:${process.env.DB_PORT} | database: ${process.env.DB_NAME}`);
    connection.release();

    await pool.query(CREATE_USERS_TABLE);
    console.log("MySQL: users table ready");

    await pool.query(CREATE_VEHICLES_TABLE);
    // Column added after the table was first created; keeps older databases in step
    await pool.query(ADD_VEHICLE_TYPE_OTHER_COLUMN);
    await pool.query(ALLOW_VEHICLES_WITHOUT_ACCOUNT);
    await pool.query(ADD_VEHICLE_EDIT_PIN_COLUMN);
    console.log("MySQL: vehicles table ready");

    await pool.query(CREATE_VEHICLE_CONTACTS_TABLE);
    console.log("MySQL: vehicle_contacts table ready");

    await pool.query(CREATE_QR_CODES_TABLE);
    console.log("MySQL: qr_codes table ready");
  } catch (error) {
    console.error(`MySQL connection failed: ${error.message}`);
    console.error("Check that MySQL is running (XAMPP) and the DB_* values in server/.env are correct.");
    process.exit(1);
  }
};

// Close all connections cleanly when the server stops
const closeDB = async (signal) => {
  await pool.end();
  console.log(`MySQL pool closed (${signal})`);
  process.exit(0);
};

process.on("SIGINT", () => closeDB("SIGINT"));
process.on("SIGTERM", () => closeDB("SIGTERM"));

export default pool;

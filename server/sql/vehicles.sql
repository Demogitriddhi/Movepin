-- =====================================================================
-- Movepin: vehicle tables (the "Add Vehicle" form)
-- Database: movepin  (MariaDB / MySQL in XAMPP)
--
-- The server creates these tables automatically on start
-- (server/config/database.js). This file holds the same SQL so you can
-- read it field by field or run it by hand in phpMyAdmin.
-- Run order matters: users -> vehicles -> vehicle_contacts.
-- =====================================================================

USE movepin;

-- ---------------------------------------------------------------------
-- Table 1: vehicles  (one row per vehicle)
--
--  Form field                     -> Column
--  -----------------------------------------------------------------
--  (logged-in user)               -> user_id
--  Vehicle type                   -> type        car | bike | rickshaw | truck | bus | other
--  "Other" text box               -> type_other  only filled when type = 'other'
--  Registration number            -> registration_no   stored as GJ01AB1234
--  Vehicle registration name      -> registration_name name as on the RC
--  Full name                      -> owner_name
--  City                           -> city
--  "Allow direct calls" checkbox  -> direct_call_opt_in 0 = no, 1 = yes
--  (set by the app)               -> status, created_at, updated_at
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vehicles (
  id                 INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id            INT UNSIGNED NOT NULL,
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ---------------------------------------------------------------------
-- Table 2: vehicle_contacts  (the "Phone numbers" repeater: 1 to 5 rows per vehicle)
--
--  Form field              -> Column
--  -----------------------------------------------------------------
--  (the vehicle)           -> vehicle_id
--  Phone number (+91)      -> phone       10 digits, without +91
--  Relation                -> relation    self | father | mother | husband | wife | son |
--                                         daughter | brother | sister | relative | friend |
--                                         driver | other
--  (row position)          -> sort_order  0 = first number in the form
-- ---------------------------------------------------------------------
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;


-- =====================================================================
-- Example queries (what the app runs, with sample values)
-- Replace 1 / 10 with real ids. The app uses ? placeholders instead.
-- =====================================================================

-- Add a vehicle (the form's Vehicle details + Person details)
-- INSERT INTO vehicles (user_id, type, type_other, registration_no, registration_name, owner_name, city, direct_call_opt_in)
-- VALUES (1, 'car', NULL, 'GJ01AB1234', 'Bhut Riddhi', 'Bhut Riddhi', 'Ahmedabad', 0);

-- Add its phone numbers (one row per repeater row; vehicle_id = id from the insert above)
-- INSERT INTO vehicle_contacts (vehicle_id, phone, relation, sort_order) VALUES
--   (10, '7405422220', 'self',   0),
--   (10, '9876543210', 'father', 1);

-- A user's vehicles
-- SELECT * FROM vehicles WHERE user_id = 1 ORDER BY status = 'active' DESC, created_at DESC;

-- A vehicle with all its phone numbers
-- SELECT v.registration_no, v.type, v.type_other, v.registration_name, v.owner_name, v.city,
--        c.phone, c.relation
-- FROM vehicles v
-- LEFT JOIN vehicle_contacts c ON c.vehicle_id = v.id
-- WHERE v.id = 10
-- ORDER BY c.sort_order;

-- Edit a vehicle (contacts are replaced: delete, then insert the new list)
-- UPDATE vehicles
-- SET type = 'other', type_other = 'Tractor', registration_no = 'GJ01AB1234',
--     registration_name = 'Bhut Riddhi', owner_name = 'Bhut Riddhi', city = 'Surat', direct_call_opt_in = 1
-- WHERE id = 10 AND user_id = 1;
-- DELETE FROM vehicle_contacts WHERE vehicle_id = 10;

-- Deactivate a vehicle (the record is kept)
-- UPDATE vehicles SET status = 'inactive' WHERE id = 10 AND user_id = 1;

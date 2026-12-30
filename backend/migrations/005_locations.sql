-- State, city and district lists for the registration form. Each city belongs to one state; a district row belongs to one
-- city, so a city that spans several districts has one row for each. The records are in 006_location_data.sql.
CREATE TABLE states (
  id SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(60) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_states_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE cities (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  state_id SMALLINT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cities_state_name (state_id, name),
  CONSTRAINT fk_cities_state FOREIGN KEY (state_id) REFERENCES states (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE districts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  city_id INT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_districts_city_name (city_id, name),
  CONSTRAINT fk_districts_city FOREIGN KEY (city_id) REFERENCES cities (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- What was chosen at registration. Empty for accounts created before this change.
ALTER TABLE users
  ADD COLUMN district VARCHAR(80) NULL AFTER city,
  ADD COLUMN state_id SMALLINT UNSIGNED NULL AFTER pincode,
  ADD COLUMN city_id INT UNSIGNED NULL AFTER state_id,
  ADD COLUMN district_id INT UNSIGNED NULL AFTER city_id,
  ADD CONSTRAINT fk_users_state FOREIGN KEY (state_id) REFERENCES states (id),
  ADD CONSTRAINT fk_users_city FOREIGN KEY (city_id) REFERENCES cities (id),
  ADD CONSTRAINT fk_users_district FOREIGN KEY (district_id) REFERENCES districts (id);

-- Removes District: the registration form now uses only state and city.
-- DESTRUCTIVE: deletes the districts table and any district saved on an account. Back up the database first.
-- Deploy the code that no longer uses District before running this; the earlier code cannot register people without it.
-- states, cities and users.state_id / users.city_id are not touched.
--
-- Review before running. The only reference to districts should be users.district_id:
--   SELECT TABLE_NAME, COLUMN_NAME, CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
--    WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = 'districts';
-- Accounts that will lose a saved district:
--   SELECT id, state, city, district FROM users WHERE district IS NOT NULL;
ALTER TABLE users DROP FOREIGN KEY fk_users_district;
ALTER TABLE users
  DROP COLUMN district_id,
  DROP COLUMN district;
DROP TABLE districts;

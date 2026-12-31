-- Login codes for owners and staff. They reuse email_otps, so only the list of purposes grows; no row changes.
-- For a login, token_hash identifies the browser that passed the password check, from the moment the code is sent.
ALTER TABLE email_otps
  MODIFY purpose ENUM('registration','password_reset','login','admin_login') NOT NULL;
